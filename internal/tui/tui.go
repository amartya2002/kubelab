// Package tui is the Bubble Tea terminal UI: browse projects, employees, tasks and conversations,
// read messages as they stream in, and send messages — all through the same local API as the web app.
package tui

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/charmbracelet/bubbles/textinput"
	"github.com/charmbracelet/bubbles/viewport"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"

	"github.com/psylog/relay/internal/client"
)

var (
	tabStyle    = lipgloss.NewStyle().Padding(0, 2)
	activeTab   = tabStyle.Bold(true).Foreground(lipgloss.Color("15")).Background(lipgloss.Color("63"))
	dim         = lipgloss.NewStyle().Foreground(lipgloss.Color("244"))
	selected    = lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("212"))
	errStyle    = lipgloss.NewStyle().Foreground(lipgloss.Color("203"))
	userStyle   = lipgloss.NewStyle().Foreground(lipgloss.Color("81")).Bold(true)
	agentStyle  = lipgloss.NewStyle().Foreground(lipgloss.Color("214")).Bold(true)
	systemStyle = dim.Italic(true)
)

var tabs = []string{"Projects", "Employees", "Conversations", "Tasks"}

type mode int

const (
	modeList mode = iota
	modeChat
)

type model struct {
	c      *client.Client
	wid    string
	w, h   int
	tab    int
	mode   mode
	cursor [4]int

	projects      []client.Project
	employees     []client.Employee
	conversations []client.Conversation
	tasks         []client.Task
	names         map[string]string

	chat     *client.Conversation
	messages []client.Message
	vp       viewport.Model
	input    textinput.Model
	status   string
	err      error
}

type (
	loadedMsg struct {
		projects      []client.Project
		employees     []client.Employee
		conversations []client.Conversation
		tasks         []client.Task
		err           error
	}
	messagesMsg struct {
		id   string
		msgs []client.Message
		err  error
	}
	sentMsg struct{ err error }
	tickMsg time.Time
)

// Run starts the TUI.
func Run(c *client.Client, workspaceID string) error {
	in := textinput.New()
	in.Placeholder = "Message (use @Name to address an employee) — enter to send, esc to go back"
	in.CharLimit = 2000
	m := &model{c: c, wid: workspaceID, input: in, vp: viewport.New(80, 20), names: map[string]string{}}
	_, err := tea.NewProgram(m, tea.WithAltScreen()).Run()
	return err
}

func (m *model) Init() tea.Cmd { return tea.Batch(m.load(), tick()) }

func tick() tea.Cmd { return tea.Tick(1200*time.Millisecond, func(t time.Time) tea.Msg { return tickMsg(t) }) }

func (m *model) load() tea.Cmd {
	return func() tea.Msg {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		var out loadedMsg
		if out.projects, out.err = m.c.Projects(ctx, m.wid); out.err != nil {
			return out
		}
		if out.employees, out.err = m.c.Employees(ctx, m.wid); out.err != nil {
			return out
		}
		if out.conversations, out.err = m.c.Conversations(ctx, m.wid, ""); out.err != nil {
			return out
		}
		out.tasks, out.err = m.c.Tasks(ctx, m.wid)
		return out
	}
}

func (m *model) loadMessages(id string) tea.Cmd {
	return func() tea.Msg {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		msgs, err := m.c.Messages(ctx, m.wid, id)
		return messagesMsg{id: id, msgs: msgs, err: err}
	}
}

func (m *model) count() int {
	switch m.tab {
	case 0:
		return len(m.projects)
	case 1:
		return len(m.employees)
	case 2:
		return len(m.conversations)
	}
	return len(m.tasks)
}

func (m *model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch v := msg.(type) {
	case tea.WindowSizeMsg:
		m.w, m.h = v.Width, v.Height
		m.vp.Width, m.vp.Height = v.Width-2, v.Height-6
		m.input.Width = v.Width - 4
		m.renderChat()
	case loadedMsg:
		if v.err != nil {
			m.err = v.err
			return m, nil
		}
		m.err = nil
		m.projects, m.employees, m.conversations, m.tasks = v.projects, v.employees, v.conversations, v.tasks
		for _, e := range v.employees {
			m.names[e.ID] = e.Name
		}
	case messagesMsg:
		if m.chat != nil && v.id == m.chat.ID && v.err == nil {
			atBottom := m.vp.AtBottom()
			m.messages = v.msgs
			m.renderChat()
			if atBottom {
				m.vp.GotoBottom()
			}
		} else if v.err != nil {
			m.err = v.err
		}
	case sentMsg:
		if v.err != nil {
			m.err = v.err
		} else {
			m.status = "sent"
		}
		if m.chat != nil {
			return m, m.loadMessages(m.chat.ID)
		}
	case tickMsg:
		cmds := []tea.Cmd{tick()}
		if m.mode == modeChat && m.chat != nil {
			cmds = append(cmds, m.loadMessages(m.chat.ID))
		} else {
			cmds = append(cmds, m.load())
		}
		return m, tea.Batch(cmds...)
	case tea.KeyMsg:
		return m.key(v)
	}
	return m, nil
}

func (m *model) key(k tea.KeyMsg) (tea.Model, tea.Cmd) {
	if m.mode == modeChat {
		switch k.String() {
		case "esc":
			m.mode, m.chat = modeList, nil
			m.input.Blur()
			return m, nil
		case "ctrl+c":
			return m, tea.Quit
		case "enter":
			text := strings.TrimSpace(m.input.Value())
			if text == "" || m.chat == nil {
				return m, nil
			}
			m.input.SetValue("")
			id := m.chat.ID
			return m, func() tea.Msg {
				ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
				defer cancel()
				return sentMsg{err: m.c.Send(ctx, m.wid, id, text)}
			}
		case "pgup", "pgdown", "up", "down":
			var cmd tea.Cmd
			m.vp, cmd = m.vp.Update(k)
			return m, cmd
		}
		var cmd tea.Cmd
		m.input, cmd = m.input.Update(k)
		return m, cmd
	}
	switch k.String() {
	case "q", "ctrl+c":
		return m, tea.Quit
	case "tab", "right", "l":
		m.tab = (m.tab + 1) % len(tabs)
	case "shift+tab", "left", "h":
		m.tab = (m.tab + len(tabs) - 1) % len(tabs)
	case "1", "2", "3", "4":
		m.tab = int(k.String()[0] - '1')
	case "down", "j":
		if m.cursor[m.tab] < m.count()-1 {
			m.cursor[m.tab]++
		}
	case "up", "k":
		if m.cursor[m.tab] > 0 {
			m.cursor[m.tab]--
		}
	case "r":
		return m, m.load()
	case "enter":
		if m.tab == 2 && len(m.conversations) > 0 {
			c := m.conversations[m.cursor[2]]
			m.chat, m.mode, m.messages = &c, modeChat, nil
			m.status = ""
			m.vp.SetContent("Loading…")
			return m, tea.Batch(m.input.Focus(), m.loadMessages(c.ID))
		}
	}
	return m, nil
}

func (m *model) renderChat() {
	var b strings.Builder
	for _, msg := range m.messages {
		switch {
		case msg.AuthorType == "user":
			b.WriteString(userStyle.Render("You") + "\n" + wrap(msg.Content, m.vp.Width) + "\n\n")
		case msg.Kind == "activity":
			b.WriteString(dim.Render("  ⚙ "+msg.Content) + "\n")
		case msg.AuthorType == "system" || msg.Kind == "system" || msg.Kind == "context" || msg.Kind == "handoff":
			b.WriteString(systemStyle.Render("— "+msg.Content) + "\n\n")
		case msg.Kind == "error":
			b.WriteString(errStyle.Render("✗ "+msg.Content) + "\n\n")
		case msg.Kind == "blocker":
			b.WriteString(errStyle.Render("⏸ Blocked: "+msg.Content+" (answer in the web UI)") + "\n\n")
		default:
			name := m.names[msg.AuthorID]
			if name == "" {
				name = "Employee"
			}
			suffix := ""
			if msg.Status == "streaming" {
				suffix = dim.Render(" …typing")
			}
			b.WriteString(agentStyle.Render(name) + suffix + "\n" + wrap(msg.Content, m.vp.Width) + "\n\n")
		}
	}
	m.vp.SetContent(b.String())
}

func wrap(s string, w int) string {
	if w < 20 {
		return s
	}
	return lipgloss.NewStyle().Width(w).Render(s)
}

func (m *model) View() string {
	var b strings.Builder
	if m.mode == modeChat && m.chat != nil {
		b.WriteString(selected.Render(m.chat.Title) + dim.Render("   esc: back · pgup/pgdn: scroll") + "\n")
		b.WriteString(m.vp.View() + "\n")
		b.WriteString(m.input.View())
		if m.err != nil {
			b.WriteString("\n" + errStyle.Render(m.err.Error()))
		}
		return b.String()
	}
	for i, t := range tabs {
		if i == m.tab {
			b.WriteString(activeTab.Render(fmt.Sprintf("%d %s", i+1, t)))
		} else {
			b.WriteString(tabStyle.Render(fmt.Sprintf("%d %s", i+1, t)))
		}
	}
	b.WriteString("\n\n")
	rows := m.rows()
	if len(rows) == 0 {
		b.WriteString(dim.Render("  Nothing here yet.") + "\n")
	}
	max := m.h - 6
	start := 0
	if m.cursor[m.tab] >= max && max > 0 {
		start = m.cursor[m.tab] - max + 1
	}
	for i := start; i < len(rows) && (max <= 0 || i < start+max); i++ {
		line := "  " + rows[i]
		if i == m.cursor[m.tab] {
			line = selected.Render("▸ " + rows[i])
		}
		b.WriteString(line + "\n")
	}
	b.WriteString("\n" + dim.Render("tab/1-4 switch · ↑↓ move · enter open conversation · r refresh · q quit"))
	if m.err != nil {
		b.WriteString("\n" + errStyle.Render(m.err.Error()))
	}
	return b.String()
}

func (m *model) rows() []string {
	var out []string
	switch m.tab {
	case 0:
		for _, p := range m.projects {
			out = append(out, fmt.Sprintf("%-28s %-10s %d/%d tasks · %d conversations", trunc(p.Name, 28), p.Status, p.TaskDone, p.TaskTotal, p.ConversationCount))
		}
	case 1:
		for _, e := range m.employees {
			out = append(out, fmt.Sprintf("%-12s %-20s %-8s %s/%s (%s)", e.Name, trunc(e.Role, 20), e.Status, e.Provider, e.Model, e.Effort))
		}
	case 2:
		for _, c := range m.conversations {
			live := ""
			if c.ActiveExecutions > 0 {
				live = fmt.Sprintf("  ● %d working", c.ActiveExecutions)
			}
			out = append(out, fmt.Sprintf("%-34s %s%s", trunc(c.Title, 34), dim.Render(trunc(oneLine(c.LastMessage), 40)), live))
		}
	case 3:
		for _, t := range m.tasks {
			who := "unassigned"
			if t.AssigneeID != nil {
				who = m.names[*t.AssigneeID]
			}
			out = append(out, fmt.Sprintf("%-12s %-8s %-10s %s", t.Status, t.Priority, who, trunc(t.Title, 50)))
		}
	}
	return out
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

func trunc(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n-1]) + "…"
}
