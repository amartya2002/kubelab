package api

import (
	"database/sql"
	"errors"
	"math"
	"regexp"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/events"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
)

// mountLearning records per-user study progress: completions, bookmarks and quiz scores for
// question packages, DSA topics and system design topics. XP is awarded at most once per
// item and action, so repeating an action never inflates the score.
func (s *Server) mountLearning(r chi.Router) {
	r.Get("/learning/progress", s.get(s.getLearningProgress))
	r.Post("/learning/progress", s.act(s.recordLearningProgress))
}

var learningItemID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$`)

var learningKinds = map[string]bool{"question": true, "dsa": true, "sysdesign": true, "problem": true}

// learningXP is the one-time reward for each action. Quiz XP scales with the score.
func learningXP(kind, action string, score int64) int64 {
	switch action {
	case "complete":
		switch kind {
		case "question":
			return 25
		case "problem":
			return 20
		}
		return 50
	case "quiz":
		if score < 60 {
			return 0
		}
		return 10 + score/5
	}
	return 0
}

// LearningLevel converts total XP into a level. Level n needs 100*n*(n-1)/2 XP, so each level
// costs 100 XP more than the previous one.
func LearningLevel(xp int64) (level, floor, next int64) {
	if xp < 0 {
		xp = 0
	}
	n := int64((1 + math.Sqrt(1+8*float64(xp)/100)) / 2)
	if n < 1 {
		n = 1
	}
	cost := func(l int64) int64 { return 100 * l * (l - 1) / 2 }
	for cost(n+1) <= xp {
		n++
	}
	for n > 1 && cost(n) > xp {
		n--
	}
	return n, cost(n), cost(n + 1)
}

// LearningStreak counts consecutive active UTC days ending today or yesterday. Days must be
// sorted newest first in YYYY-MM-DD form.
func LearningStreak(days []string, now time.Time) (current, longest int64) {
	if len(days) == 0 {
		return 0, 0
	}
	parsed := make([]time.Time, 0, len(days))
	for _, d := range days {
		t, err := time.Parse("2006-01-02", d)
		if err == nil {
			parsed = append(parsed, t)
		}
	}
	if len(parsed) == 0 {
		return 0, 0
	}
	run := int64(1)
	longest = 1
	for i := 1; i < len(parsed); i++ {
		if parsed[i-1].Sub(parsed[i]) == 24*time.Hour {
			run++
		} else {
			run = 1
		}
		if run > longest {
			longest = run
		}
	}
	today := time.Date(now.UTC().Year(), now.UTC().Month(), now.UTC().Day(), 0, 0, 0, 0, time.UTC)
	gap := today.Sub(parsed[0])
	if gap > 24*time.Hour {
		return 0, longest
	}
	current = 1
	for i := 1; i < len(parsed); i++ {
		if parsed[i-1].Sub(parsed[i]) != 24*time.Hour {
			break
		}
		current++
	}
	return current, longest
}

func (s *Server) learningSummary(c *Ctx) (map[string]any, error) {
	ctx := c.R.Context()
	uid := c.P.User.ID
	items, err := c.Q().ListLearningProgress(ctx, store.ListLearningProgressParams{WorkspaceID: c.WID(), UserID: uid})
	if err != nil {
		return nil, err
	}
	xp, err := c.Q().SumLearningXP(ctx, store.SumLearningXPParams{WorkspaceID: c.WID(), UserID: uid})
	if err != nil {
		return nil, err
	}
	days, err := c.Q().ListLearningDays(ctx, store.ListLearningDaysParams{WorkspaceID: c.WID(), UserID: uid})
	if err != nil {
		return nil, err
	}
	recent, err := c.Q().ListRecentLearningEvents(ctx, store.ListRecentLearningEventsParams{WorkspaceID: c.WID(), UserID: uid})
	if err != nil {
		return nil, err
	}
	dayNames := make([]string, len(days))
	for i, d := range days {
		dayNames[i] = d.Day
	}
	streak, longest := LearningStreak(dayNames, time.Now())
	level, floor, next := LearningLevel(xp)
	completed := map[string]int64{"question": 0, "dsa": 0, "sysdesign": 0}
	for _, it := range items {
		if it.Completed == 1 {
			completed[it.ItemKind]++
		}
	}
	return map[string]any{
		"items":  items,
		"days":   days,
		"recent": recent,
		"stats": map[string]any{
			"xp": xp, "level": level, "levelFloor": floor, "nextLevelXp": next,
			"streak": streak, "longestStreak": longest, "completed": completed,
		},
	}, nil
}

func (s *Server) getLearningProgress(c *Ctx) (any, error) {
	return s.learningSummary(c)
}

func (s *Server) recordLearningProgress(c *Ctx) (any, error) {
	var body struct {
		Kind   string `json:"kind" validate:"required"`
		ItemID string `json:"itemId" validate:"required"`
		Action string `json:"action" validate:"required"`
		Score  int64  `json:"score"`
	}
	if err := c.Bind(&body); err != nil {
		return nil, err
	}
	if !learningKinds[body.Kind] {
		return nil, apperr.Field("kind", "must be question, dsa, or sysdesign")
	}
	if !learningItemID.MatchString(body.ItemID) {
		return nil, apperr.Field("itemId", "must be 1-128 letters, digits, '.', ':', '_' or '-'")
	}
	switch body.Action {
	case "complete", "uncomplete", "bookmark", "unbookmark", "quiz":
	default:
		return nil, apperr.Field("action", "must be complete, uncomplete, bookmark, unbookmark, or quiz")
	}
	if body.Score < 0 || body.Score > 100 {
		return nil, apperr.Field("score", "must be between 0 and 100")
	}
	ctx := c.R.Context()
	uid := c.P.User.ID
	var awarded int64
	err := s.Bus.Tx(ctx, func(tx *events.Tx) error {
		cur, err := tx.Q.GetLearningProgress(ctx, store.GetLearningProgressParams{WorkspaceID: c.WID(), UserID: uid, ItemKind: body.Kind, ItemID: body.ItemID})
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		next := store.UpsertLearningProgressParams{
			WorkspaceID: c.WID(), UserID: uid, ItemKind: body.Kind, ItemID: body.ItemID,
			Completed: cur.Completed, Bookmarked: cur.Bookmarked, BestScore: cur.BestScore, CompletedAt: cur.CompletedAt,
		}
		now := time.Now().UTC().Format("2006-01-02T15:04:05.000Z")
		switch body.Action {
		case "complete":
			next.Completed = 1
			if next.CompletedAt == nil {
				next.CompletedAt = &now
			}
		case "uncomplete":
			next.Completed, next.CompletedAt = 0, nil
		case "bookmark":
			next.Bookmarked = 1
		case "unbookmark":
			next.Bookmarked = 0
		case "quiz":
			if body.Score > next.BestScore {
				next.BestScore = body.Score
			}
		}
		if _, err := tx.Q.UpsertLearningProgress(ctx, next); err != nil {
			return err
		}
		xp := learningXP(body.Kind, body.Action, body.Score)
		if xp > 0 {
			n, err := tx.Q.HasLearningAward(ctx, store.HasLearningAwardParams{WorkspaceID: c.WID(), UserID: uid, ItemKind: body.Kind, ItemID: body.ItemID, Action: body.Action})
			if err != nil {
				return err
			}
			if n > 0 {
				xp = 0
			}
		}
		awarded = xp
		return tx.Q.CreateLearningEvent(ctx, store.CreateLearningEventParams{
			ID: ids.New("lev"), WorkspaceID: c.WID(), UserID: uid, ItemKind: body.Kind, ItemID: body.ItemID, Action: body.Action, Xp: xp,
		})
	})
	if err != nil {
		return nil, err
	}
	out, err := s.learningSummary(c)
	if err != nil {
		return nil, err
	}
	out["awardedXp"] = awarded
	return out, nil
}
