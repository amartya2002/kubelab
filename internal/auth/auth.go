// Package auth implements local account authentication: Argon2id password hashing,
// server-side sessions, CSRF/Origin protection and a CLI service token.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/argon2"

	"github.com/psylog/relay/internal/db"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

// Errors returned by the service.
var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrSetupDone          = errors.New("setup already completed")
	ErrUnauthenticated    = errors.New("not authenticated")
	ErrWeakPassword       = errors.New("password must be at least 10 characters")
	ErrRateLimited        = errors.New("too many failed attempts; try again later")
)

// MinPasswordLength is enforced on account creation and password change.
const MinPasswordLength = 10

// Argon2id parameters (OWASP-recommended minimum profile, tuned for interactive logins).
const (
	argonTime    = 2
	argonMemory  = 64 * 1024
	argonThreads = 2
	argonKeyLen  = 32
	saltLen      = 16
)

// HashPassword returns a PHC-formatted Argon2id hash.
func HashPassword(password string) (string, error) {
	salt := make([]byte, saltLen)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key := argon2.IDKey([]byte(password), salt, argonTime, argonMemory, argonThreads, argonKeyLen)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, argonMemory, argonTime, argonThreads,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key)), nil
}

// VerifyPassword checks password against a PHC hash in constant time.
func VerifyPassword(password, encoded string) bool {
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false
	}
	var version int
	var m, t uint32
	var p uint8
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil {
		return false
	}
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p); err != nil {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil {
		return false
	}
	got := argon2.IDKey([]byte(password), salt, t, m, p, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1
}

// Principal is the authenticated caller of a request.
type Principal struct {
	User    store.User
	Session *store.Session // nil for the CLI service token
	Via     string         // "session" or "cli"
}

// CSRFToken is the per-session token browsers echo in X-CSRF-Token.
func (p *Principal) CSRFToken() string {
	if p.Session == nil {
		return ""
	}
	return p.Session.CsrfToken
}

// Service manages accounts and sessions.
type Service struct {
	db          *db.DB
	sessionTTL  time.Duration
	mu          sync.Mutex
	failures    map[string][]time.Time
	cliToken    string
	dummyHash   string
	setupMu     sync.Mutex
	hashLimiter chan struct{}
}

// NewService creates the auth service. cliToken (may be empty) authenticates the local CLI as the owner.
func NewService(d *db.DB, sessionDays int, cliToken string) *Service {
	dummy, _ := HashPassword("relay-dummy-password")
	return &Service{db: d, sessionTTL: time.Duration(sessionDays) * 24 * time.Hour, failures: map[string][]time.Time{},
		cliToken: cliToken, dummyHash: dummy, hashLimiter: make(chan struct{}, 2)}
}

func (s *Service) hash(password string) (string, error) {
	s.hashLimiter <- struct{}{}
	defer func() { <-s.hashLimiter }()
	return HashPassword(password)
}

func (s *Service) verify(password, hash string) bool {
	s.hashLimiter <- struct{}{}
	defer func() { <-s.hashLimiter }()
	return VerifyPassword(password, hash)
}

// NeedsSetup reports whether no account exists yet.
func (s *Service) NeedsSetup(ctx context.Context) (bool, error) {
	n, err := s.db.R.CountUsers(ctx)
	return n == 0, err
}

// CreateOwner creates the first account. It fails once any user exists.
func (s *Service) CreateOwner(ctx context.Context, name, email, password string) (store.User, error) {
	if len(password) < MinPasswordLength {
		return store.User{}, ErrWeakPassword
	}
	hash, err := s.hash(password)
	if err != nil {
		return store.User{}, err
	}
	s.setupMu.Lock()
	defer s.setupMu.Unlock()
	var user store.User
	err = s.db.Tx(ctx, func(q *store.Queries) error {
		n, err := q.CountUsers(ctx)
		if err != nil {
			return err
		}
		if n > 0 {
			return ErrSetupDone
		}
		user, err = q.CreateUser(ctx, store.CreateUserParams{ID: ids.New(ids.User), Email: strings.ToLower(strings.TrimSpace(email)), Name: strings.TrimSpace(name), PasswordHash: hash})
		return err
	})
	return user, err
}

// Login verifies credentials and returns a new session plus its raw token.
func (s *Service) Login(ctx context.Context, email, password, ip, userAgent string) (store.Session, string, store.User, error) {
	key := ip + "|" + strings.ToLower(email)
	if s.limited(key) {
		return store.Session{}, "", store.User{}, ErrRateLimited
	}
	user, err := s.db.R.GetUserByEmail(ctx, strings.ToLower(strings.TrimSpace(email)))
	if errors.Is(err, sql.ErrNoRows) {
		s.verify(password, s.dummyHash) // equalise timing
		s.fail(key)
		return store.Session{}, "", store.User{}, ErrInvalidCredentials
	}
	if err != nil {
		return store.Session{}, "", store.User{}, err
	}
	if !s.verify(password, user.PasswordHash) {
		s.fail(key)
		return store.Session{}, "", store.User{}, ErrInvalidCredentials
	}
	s.clear(key)
	sess, token, err := s.NewSession(ctx, user.ID, userAgent)
	return sess, token, user, err
}

// NewSession creates a session for userID and returns it with the raw (unhashed) token.
func (s *Service) NewSession(ctx context.Context, userID, userAgent string) (store.Session, string, error) {
	token, err := randomToken(32)
	if err != nil {
		return store.Session{}, "", err
	}
	csrf, err := randomToken(24)
	if err != nil {
		return store.Session{}, "", err
	}
	if len(userAgent) > 300 {
		userAgent = userAgent[:300]
	}
	sess, err := s.db.W.CreateSession(ctx, store.CreateSessionParams{ID: ids.New(ids.Session), TokenHash: hashToken(token), UserID: userID,
		CsrfToken: csrf, UserAgent: userAgent, ExpiresAt: ids.Format(time.Now().Add(s.sessionTTL))})
	return sess, token, err
}

// Authenticate resolves a raw session token. Expired or revoked sessions fail.
func (s *Service) Authenticate(ctx context.Context, token string) (*Principal, error) {
	if token == "" {
		return nil, ErrUnauthenticated
	}
	row, err := s.db.R.GetSessionByTokenHash(ctx, hashToken(token))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrUnauthenticated
	}
	if err != nil {
		return nil, err
	}
	if row.Session.ExpiresAt <= ids.Now() {
		return nil, ErrUnauthenticated
	}
	// Refresh last-seen at most once a minute to keep reads cheap.
	if last, err := ids.Parse(row.Session.LastSeenAt); err != nil || time.Since(last) > time.Minute {
		_ = s.db.W.TouchSession(ctx, row.Session.ID)
	}
	return &Principal{User: row.User, Session: &row.Session, Via: "session"}, nil
}

// AuthenticateCLI resolves the local service token to the owner account.
func (s *Service) AuthenticateCLI(ctx context.Context, token string) (*Principal, error) {
	if s.cliToken == "" || subtle.ConstantTimeCompare([]byte(token), []byte(s.cliToken)) != 1 {
		return nil, ErrUnauthenticated
	}
	user, err := s.db.R.GetFirstUser(ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return &Principal{Via: "cli"}, nil // no account yet (demo seed may create one)
	}
	if err != nil {
		return nil, err
	}
	return &Principal{User: user, Via: "cli"}, nil
}

// Revoke revokes a session belonging to userID.
func (s *Service) Revoke(ctx context.Context, sessionID, userID string) error {
	n, err := s.db.W.RevokeSession(ctx, store.RevokeSessionParams{ID: sessionID, UserID: userID})
	if err != nil {
		return err
	}
	if n == 0 {
		return sql.ErrNoRows
	}
	return nil
}

// ChangePassword verifies the current password, sets the new one and revokes other sessions.
func (s *Service) ChangePassword(ctx context.Context, p *Principal, current, next string) error {
	if len(next) < MinPasswordLength {
		return ErrWeakPassword
	}
	if !s.verify(current, p.User.PasswordHash) {
		return ErrInvalidCredentials
	}
	hash, err := s.hash(next)
	if err != nil {
		return err
	}
	return s.db.Tx(ctx, func(q *store.Queries) error {
		if err := q.UpdateUserPassword(ctx, store.UpdateUserPasswordParams{PasswordHash: hash, ID: p.User.ID}); err != nil {
			return err
		}
		keep := ""
		if p.Session != nil {
			keep = p.Session.ID
		}
		return q.RevokeOtherSessions(ctx, store.RevokeOtherSessionsParams{UserID: p.User.ID, ID: keep})
	})
}

// HashPassword exposes hashing for seeding.
func (s *Service) HashPassword(password string) (string, error) { return s.hash(password) }

// Cleanup removes expired sessions.
func (s *Service) Cleanup(ctx context.Context) error { return s.db.W.DeleteStaleSessions(ctx) }

const (
	maxFailures = 8
	failWindow  = 10 * time.Minute
)

func (s *Service) limited(key string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	cut := time.Now().Add(-failWindow)
	kept := s.failures[key][:0]
	for _, t := range s.failures[key] {
		if t.After(cut) {
			kept = append(kept, t)
		}
	}
	s.failures[key] = kept
	return len(kept) >= maxFailures
}

func (s *Service) fail(key string) {
	s.mu.Lock()
	s.failures[key] = append(s.failures[key], time.Now())
	s.mu.Unlock()
}

func (s *Service) clear(key string) {
	s.mu.Lock()
	delete(s.failures, key)
	s.mu.Unlock()
}

func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// RandomToken returns n random bytes, base64url encoded.
func RandomToken(n int) (string, error) { return randomToken(n) }

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
