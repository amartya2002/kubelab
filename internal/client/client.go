// Package client is the Go HTTP client the CLI and TUI use to talk to the local service.
package client

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

// Client calls the Relay API with the local service token.
type Client struct {
	Base  string
	Token string
	HTTP  *http.Client
}

// New creates a client.
func New(base, token string) *Client {
	return &Client{Base: base, Token: token, HTTP: &http.Client{Timeout: 30 * time.Second}}
}

// APIError is a decoded error envelope.
type APIError struct {
	Status  int
	Code    string
	Message string
}

func (e *APIError) Error() string { return e.Message }

// Do performs a request and decodes the JSON response into out (may be nil).
func (c *Client) Do(ctx context.Context, method, path string, body, out any) error {
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.Base+path, rd)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 400 {
		var env struct {
			Error struct{ Code, Message string } `json:"error"`
		}
		_ = json.Unmarshal(data, &env)
		msg := env.Error.Message
		if msg == "" {
			msg = fmt.Sprintf("%s %s: HTTP %d", method, path, resp.StatusCode)
		}
		return &APIError{Status: resp.StatusCode, Code: env.Error.Code, Message: msg}
	}
	if out != nil && len(data) > 0 {
		return json.Unmarshal(data, out)
	}
	return nil
}

// Get is shorthand for GET.
func (c *Client) Get(ctx context.Context, path string, out any) error {
	return c.Do(ctx, http.MethodGet, path, nil, out)
}

// Post is shorthand for POST.
func (c *Client) Post(ctx context.Context, path string, body, out any) error {
	return c.Do(ctx, http.MethodPost, path, body, out)
}

// Workspace is the slice of a workspace the CLI needs.
type Workspace struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Slug string `json:"slug"`
}

// Project is the slice of a project the CLI needs.
type Project struct {
	ID                string `json:"id"`
	Name              string `json:"name"`
	Description       string `json:"description"`
	Status            string `json:"status"`
	Directory         string `json:"directory"`
	TaskTotal         int    `json:"taskTotal"`
	TaskDone          int    `json:"taskDone"`
	ConversationCount int    `json:"conversationCount"`
	EmployeeCount     int    `json:"employeeCount"`
}

// Employee is the slice of an employee the CLI needs.
type Employee struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Role     string `json:"role"`
	Provider string `json:"provider"`
	Model    string `json:"model"`
	Effort   string `json:"effort"`
	Status   string `json:"status"`
}

// Conversation is the slice of a conversation the CLI needs.
type Conversation struct {
	ID               string `json:"id"`
	ProjectID        string `json:"projectId"`
	Title            string `json:"title"`
	LastMessage      string `json:"lastMessage"`
	LastMessageAt    string `json:"lastMessageAt"`
	ActiveExecutions int    `json:"activeExecutions"`
}

// Message is a conversation message.
type Message struct {
	ID         string          `json:"id"`
	AuthorType string          `json:"authorType"`
	AuthorID   string          `json:"authorId"`
	Kind       string          `json:"kind"`
	Content    string          `json:"content"`
	Status     string          `json:"status"`
	Metadata   json.RawMessage `json:"metadata"`
	CreatedAt  string          `json:"createdAt"`
}

// Task is a task row.
type Task struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	Status      string  `json:"status"`
	Priority    string  `json:"priority"`
	AssigneeID  *string `json:"assigneeId"`
	ProjectName string  `json:"projectName"`
}

type page[T any] struct {
	Items []T `json:"items"`
}

// Workspaces lists the caller's workspaces.
func (c *Client) Workspaces(ctx context.Context) ([]Workspace, error) {
	var out struct {
		Workspaces []Workspace `json:"workspaces"`
	}
	return out.Workspaces, c.Get(ctx, "/api/workspaces", &out)
}

// Projects lists projects.
func (c *Client) Projects(ctx context.Context, wid string) ([]Project, error) {
	var out page[Project]
	return out.Items, c.Get(ctx, "/api/w/"+wid+"/projects?limit=200", &out)
}

// CreateProject creates a project.
func (c *Client) CreateProject(ctx context.Context, wid string, body map[string]any) (Project, error) {
	var out Project
	return out, c.Post(ctx, "/api/w/"+wid+"/projects", body, &out)
}

// Employees lists employees.
func (c *Client) Employees(ctx context.Context, wid string) ([]Employee, error) {
	var out page[Employee]
	return out.Items, c.Get(ctx, "/api/w/"+wid+"/employees", &out)
}

// Conversations lists conversations, optionally for one project.
func (c *Client) Conversations(ctx context.Context, wid, projectID string) ([]Conversation, error) {
	var out page[Conversation]
	q := url.Values{"limit": {"200"}}
	if projectID != "" {
		q.Set("projectId", projectID)
	}
	return out.Items, c.Get(ctx, "/api/w/"+wid+"/conversations?"+q.Encode(), &out)
}

// Messages lists a conversation's messages (oldest first).
func (c *Client) Messages(ctx context.Context, wid, convID string) ([]Message, error) {
	var out page[Message]
	return out.Items, c.Get(ctx, "/api/w/"+wid+"/conversations/"+convID+"/messages?limit=200", &out)
}

// Send posts a user message.
func (c *Client) Send(ctx context.Context, wid, convID, text string) error {
	return c.Post(ctx, "/api/w/"+wid+"/conversations/"+convID+"/messages", map[string]any{"content": text}, nil)
}

// Tasks lists tasks.
func (c *Client) Tasks(ctx context.Context, wid string) ([]Task, error) {
	var out page[Task]
	return out.Items, c.Get(ctx, "/api/w/"+wid+"/tasks?limit=200", &out)
}
