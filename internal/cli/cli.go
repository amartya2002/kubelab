// Package cli implements the `relay` command line.
package cli

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"syscall"
	"text/tabwriter"
	"time"

	"github.com/spf13/cobra"

	"github.com/psylog/relay/internal/api"
	"github.com/psylog/relay/internal/auth"
	"github.com/psylog/relay/internal/client"
	"github.com/psylog/relay/internal/config"
	"github.com/psylog/relay/internal/executor"
	"github.com/psylog/relay/internal/service"
	"github.com/psylog/relay/internal/tui"
	"github.com/psylog/relay/internal/webui"
)

type app struct {
	paths     config.Paths
	cfg       config.Config
	workspace string
}

// Execute runs the CLI.
func Execute() int {
	a := &app{}
	root := &cobra.Command{
		Use:           "relay",
		Short:         "Relay — a local-first company workspace for you and your AI employees",
		SilenceUsage:  true,
		SilenceErrors: true,
		PersistentPreRunE: func(cmd *cobra.Command, args []string) error {
			p, err := config.ResolvePaths()
			if err != nil {
				return err
			}
			a.paths = p
			cfg, err := config.Load(p)
			if err != nil {
				return err
			}
			a.cfg = cfg
			return nil
		},
	}
	root.PersistentFlags().StringVarP(&a.workspace, "workspace", "w", "", "workspace ID, slug or name (default: your first workspace)")
	root.AddCommand(a.initCmd(), a.startCmd(), a.serveCmd(), a.statusCmd(), a.stopCmd(), a.webCmd(), a.tuiCmd(),
		a.projectCmd(), a.employeeCmd(), a.conversationCmd(), a.doctorCmd(), a.demoCmd(), a.versionCmd())
	if err := root.Execute(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		return 1
	}
	return 0
}

func (a *app) logger(w io.Writer) *slog.Logger {
	return slog.New(slog.NewTextHandler(w, &slog.HandlerOptions{Level: slog.LevelInfo}))
}

// runForeground runs the service in this process.
func (a *app) runForeground(ctx context.Context) error {
	pace := 0.0
	if v := os.Getenv("RELAY_MOCK_PACE"); v != "" {
		fmt.Sscanf(v, "%f", &pace)
	}
	return service.Run(ctx, service.Options{Paths: a.paths, Config: a.cfg, Log: a.logger(os.Stderr), MockPace: pace})
}

// connect returns a client for the running service, auto-starting it when needed.
func (a *app) connect() (*client.Client, service.Runtime, error) {
	rt, err := service.EnsureRunning(a.paths, func() error { return service.SpawnDaemon(a.paths) })
	if err != nil {
		return nil, rt, err
	}
	return client.New(rt.URL, rt.Token), rt, nil
}

// workspaceID resolves the --workspace flag (or the first workspace).
func (a *app) workspaceID(ctx context.Context, c *client.Client) (string, error) {
	list, err := c.Workspaces(ctx)
	if err != nil {
		return "", err
	}
	if len(list) == 0 {
		return "", errors.New("no workspace yet: create an account and workspace in the web UI (`relay web`) or run `relay demo seed`")
	}
	if a.workspace == "" {
		return list[0].ID, nil
	}
	for _, w := range list {
		if w.ID == a.workspace || w.Slug == a.workspace || strings.EqualFold(w.Name, a.workspace) {
			return w.ID, nil
		}
	}
	return "", fmt.Errorf("workspace %q not found", a.workspace)
}

func ctx() context.Context { return context.Background() }

func (a *app) initCmd() *cobra.Command {
	var email, name string
	var passwordStdin bool
	cmd := &cobra.Command{
		Use:   "init",
		Short: "Create the config and data directories and the database",
		RunE: func(cmd *cobra.Command, args []string) error {
			if err := a.paths.EnsureDirs(); err != nil {
				return err
			}
			if _, err := os.Stat(a.paths.ConfigFile()); errors.Is(err, fs.ErrNotExist) {
				if err := config.Save(a.paths, config.Default()); err != nil {
					return err
				}
			}
			if _, ok := service.Running(a.paths); ok && email != "" {
				return errors.New("relay is running; create the account in the web UI or stop it first")
			}
			d, err := service.OpenDB(context.Background(), a.paths)
			if err != nil {
				return err
			}
			defer d.Close()
			v, _ := d.Version(context.Background())
			fmt.Printf("Config:   %s\nData:     %s\nDatabase: %s (schema v%d)\n", a.paths.ConfigFile(), a.paths.DataDir, a.paths.DBFile(), v)
			if email != "" {
				if !passwordStdin {
					return errors.New("--email requires --password-stdin")
				}
				pw, _ := bufio.NewReader(os.Stdin).ReadString('\n')
				svc := auth.NewService(d, a.cfg.SessionDays, "")
				if _, err := svc.CreateOwner(context.Background(), name, email, strings.TrimSpace(pw)); err != nil {
					return err
				}
				fmt.Printf("Created owner account %s\n", email)
			}
			fmt.Println("Next: `relay web` to open Relay and create your account.")
			return nil
		},
	}
	cmd.Flags().StringVar(&email, "email", "", "create the owner account with this email (needs --password-stdin)")
	cmd.Flags().StringVar(&name, "name", "Owner", "owner display name")
	cmd.Flags().BoolVar(&passwordStdin, "password-stdin", false, "read the owner password from stdin")
	return cmd
}

func (a *app) startCmd() *cobra.Command {
	var foreground bool
	cmd := &cobra.Command{
		Use:   "start",
		Short: "Start the Relay service (background by default)",
		RunE: func(cmd *cobra.Command, args []string) error {
			if foreground {
				ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
				defer stop()
				return a.runForeground(ctx)
			}
			if rt, ok := service.Running(a.paths); ok {
				fmt.Printf("Relay is already running at %s (pid %d)\n", rt.URL, rt.PID)
				return nil
			}
			rt, err := service.EnsureRunning(a.paths, func() error { return service.SpawnDaemon(a.paths) })
			if err != nil {
				return err
			}
			fmt.Printf("Relay started at %s (pid %d)\n", rt.URL, rt.PID)
			return nil
		},
	}
	cmd.Flags().BoolVar(&foreground, "foreground", false, "run in this terminal instead of the background")
	return cmd
}

func (a *app) serveCmd() *cobra.Command {
	return &cobra.Command{
		Use:    "serve",
		Short:  "Run the service in the foreground (used by `relay start`)",
		Hidden: true,
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			err := a.runForeground(ctx)
			if errors.Is(err, service.ErrAlreadyRunning) {
				fmt.Fprintln(os.Stderr, err)
				return nil
			}
			return err
		},
	}
}

func (a *app) statusCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "status",
		Short: "Show whether Relay is running",
		RunE: func(cmd *cobra.Command, args []string) error {
			rt, ok := service.Running(a.paths)
			if !ok {
				fmt.Println("Relay is not running. Start it with `relay start`.")
				return nil
			}
			var sys map[string]any
			c := client.New(rt.URL, rt.Token)
			if err := c.Get(ctx(), "/api/system", &sys); err != nil {
				return err
			}
			fmt.Printf("Relay %v is running\n  URL:               %s\n  PID:               %d\n  Uptime:            %vs\n  Schema version:    %v\n  Connected clients: %v\n  Active executions: %v\n  Idle shutdown:     %v min (0 = off)\n",
				sys["version"], rt.URL, rt.PID, sys["uptimeSeconds"], sys["schemaVersion"], sys["connectedClients"], sys["activeExecutions"], sys["idleShutdownMinutes"])
			return nil
		},
	}
}

func (a *app) stopCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "stop",
		Short: "Gracefully stop the Relay service",
		RunE: func(cmd *cobra.Command, args []string) error {
			rt, ok := service.Running(a.paths)
			if !ok {
				fmt.Println("Relay is not running.")
				return nil
			}
			c := client.New(rt.URL, rt.Token)
			if err := c.Post(ctx(), "/api/system/shutdown", nil, nil); err != nil {
				return err
			}
			if !service.WaitStopped(a.paths, 15*time.Second) {
				return fmt.Errorf("relay (pid %d) did not stop within 15s", rt.PID)
			}
			fmt.Println("Relay stopped.")
			return nil
		},
	}
}

func openBrowser(url string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	return cmd.Start()
}

func (a *app) webCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "web",
		Short: "Open Relay in your browser (starting the service if needed)",
		RunE: func(cmd *cobra.Command, args []string) error {
			_, rt, err := a.connect()
			if err != nil {
				return err
			}
			if err := openBrowser(rt.URL); err != nil {
				fmt.Printf("Could not open a browser (%v). Open %s manually.\n", err, rt.URL)
				return nil
			}
			fmt.Println("Opened", rt.URL)
			return nil
		},
	}
}

func (a *app) tuiCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "tui",
		Short: "Open the terminal UI",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			wid, err := a.workspaceID(ctx(), c)
			if err != nil {
				return err
			}
			return tui.Run(c, wid)
		},
	}
}

func table(rows [][]string) {
	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	for _, r := range rows {
		fmt.Fprintln(w, strings.Join(r, "\t"))
	}
	_ = w.Flush()
}

func (a *app) projectCmd() *cobra.Command {
	cmd := &cobra.Command{Use: "project", Short: "Manage projects"}
	cmd.AddCommand(&cobra.Command{
		Use: "list", Short: "List projects",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			wid, err := a.workspaceID(ctx(), c)
			if err != nil {
				return err
			}
			ps, err := c.Projects(ctx(), wid)
			if err != nil {
				return err
			}
			rows := [][]string{{"ID", "NAME", "STATUS", "TASKS", "CONVERSATIONS", "DIRECTORY"}}
			for _, p := range ps {
				rows = append(rows, []string{p.ID, p.Name, p.Status, fmt.Sprintf("%d/%d", p.TaskDone, p.TaskTotal), fmt.Sprint(p.ConversationCount), p.Directory})
			}
			table(rows)
			return nil
		},
	})
	var desc, dir string
	create := &cobra.Command{
		Use: "create <name>", Short: "Create a project", Args: cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			wid, err := a.workspaceID(ctx(), c)
			if err != nil {
				return err
			}
			p, err := c.CreateProject(ctx(), wid, map[string]any{"name": args[0], "description": desc, "directory": dir})
			if err != nil {
				return err
			}
			fmt.Printf("Created project %s (%s)\n", p.Name, p.ID)
			return nil
		},
	}
	create.Flags().StringVar(&desc, "description", "", "project description")
	create.Flags().StringVar(&dir, "directory", "", "absolute path of the project directory")
	cmd.AddCommand(create)
	return cmd
}

func (a *app) employeeCmd() *cobra.Command {
	cmd := &cobra.Command{Use: "employee", Short: "Manage employees"}
	cmd.AddCommand(&cobra.Command{
		Use: "list", Short: "List employees",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			wid, err := a.workspaceID(ctx(), c)
			if err != nil {
				return err
			}
			es, err := c.Employees(ctx(), wid)
			if err != nil {
				return err
			}
			rows := [][]string{{"ID", "NAME", "ROLE", "STATUS", "PROVIDER", "MODEL", "EFFORT"}}
			for _, e := range es {
				rows = append(rows, []string{e.ID, e.Name, e.Role, e.Status, e.Provider, e.Model, e.Effort})
			}
			table(rows)
			return nil
		},
	})
	return cmd
}

func (a *app) conversationCmd() *cobra.Command {
	cmd := &cobra.Command{Use: "conversation", Aliases: []string{"conv"}, Short: "Inspect conversations"}
	cmd.AddCommand(&cobra.Command{
		Use: "list", Short: "List conversations",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			wid, err := a.workspaceID(ctx(), c)
			if err != nil {
				return err
			}
			cs, err := c.Conversations(ctx(), wid, "")
			if err != nil {
				return err
			}
			rows := [][]string{{"ID", "TITLE", "ACTIVE", "LAST ACTIVITY"}}
			for _, cv := range cs {
				rows = append(rows, []string{cv.ID, cv.Title, fmt.Sprint(cv.ActiveExecutions), cv.LastMessageAt})
			}
			table(rows)
			return nil
		},
	})
	return cmd
}

func (a *app) demoCmd() *cobra.Command {
	cmd := &cobra.Command{Use: "demo", Short: "Seed, restore or remove sample data"}
	cmd.AddCommand(&cobra.Command{
		Use: "seed", Short: "Create a demo workspace with sample projects, employees, tasks, CRM and usage",
		RunE: func(cmd *cobra.Command, args []string) error {
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			var res struct {
				WorkspaceID, WorkspaceName string
				CreatedUser                bool
				Email, Password            string
			}
			if err := c.Post(ctx(), "/api/demo/seed", map[string]any{}, &res); err != nil {
				return err
			}
			fmt.Printf("Seeded demo workspace %q (%s).\n", res.WorkspaceName, res.WorkspaceID)
			if res.CreatedUser {
				fmt.Printf("\nOwner account created for the demo:\n  Email:    %s\n  Password: %s\n(Shown once; it is generated, not hardcoded. Change it in Settings.)\n", res.Email, res.Password)
			}
			return nil
		},
	})
	var yes bool
	reset := &cobra.Command{
		Use: "reset", Short: "Remove all demo workspaces and their data",
		RunE: func(cmd *cobra.Command, args []string) error {
			if !yes {
				fmt.Print("This permanently deletes every demo workspace and all its data. Type 'yes' to continue: ")
				ans, _ := bufio.NewReader(os.Stdin).ReadString('\n')
				if strings.TrimSpace(ans) != "yes" {
					return errors.New("aborted")
				}
			}
			c, _, err := a.connect()
			if err != nil {
				return err
			}
			var res struct{ RemovedWorkspaces int }
			if err := c.Post(ctx(), "/api/demo/reset", map[string]any{}, &res); err != nil {
				return err
			}
			fmt.Printf("Removed %d demo workspace(s).\n", res.RemovedWorkspaces)
			return nil
		},
	}
	reset.Flags().BoolVar(&yes, "yes", false, "skip the confirmation prompt")
	cmd.AddCommand(reset)
	return cmd
}

func (a *app) versionCmd() *cobra.Command {
	return &cobra.Command{Use: "version", Short: "Print the version", Run: func(*cobra.Command, []string) { fmt.Println("relay", api.Version) }}
}

func (a *app) doctorCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "doctor",
		Short: "Check the installation and environment",
		RunE: func(cmd *cobra.Command, args []string) error {
			bad := 0
			check := func(ok bool, label, detail string) {
				mark := "✓"
				if !ok {
					mark, bad = "✗", bad+1
				}
				fmt.Printf("%s %-26s %s\n", mark, label, detail)
			}
			warn := func(label, detail string) { fmt.Printf("! %-26s %s\n", label, detail) }
			check(true, "Config directory", a.paths.ConfigDir)
			check(true, "Data directory", a.paths.DataDir)
			check(true, "State directory", a.paths.StateDir)
			if err := a.paths.EnsureDirs(); err != nil {
				check(false, "Directories writable", err.Error())
			} else {
				check(true, "Directories writable", "ok")
			}
			check(a.cfg.Validate() == nil, "Configuration", fmt.Sprintf("addr %s, idle shutdown %d min, loopback-only=%v", a.cfg.Addr, a.cfg.IdleShutdownMinutes, !a.cfg.AllowNonLoopback))
			rt, running := service.Running(a.paths)
			if running {
				check(true, "Service", fmt.Sprintf("running at %s (pid %d)", rt.URL, rt.PID))
			} else {
				if ln, err := net.Listen("tcp", a.cfg.Addr); err != nil {
					check(false, "Port", fmt.Sprintf("%s is in use by another program: %v", a.cfg.Addr, err))
				} else {
					_ = ln.Close()
					check(true, "Port", a.cfg.Addr+" is free")
				}
				warn("Service", "not running (start it with `relay start`)")
				if d, err := service.OpenDB(context.Background(), a.paths); err != nil {
					check(false, "Database", err.Error())
				} else {
					v, _ := d.Version(context.Background())
					check(true, "Database", fmt.Sprintf("%s (schema v%d, WAL)", a.paths.DBFile(), v))
					d.Close()
				}
			}
			if b, err := fs.ReadFile(webui.FS(), "index.html"); err != nil || strings.Contains(string(b), "Relay UI not built") {
				warn("Embedded web UI", "not built into this binary (run `make build`)")
			} else {
				check(true, "Embedded web UI", "present")
			}
			for _, p := range executor.Catalog() {
				switch {
				case p.Binary == "":
					check(true, "Provider "+p.ID, "built in (simulated)")
				case p.Installed():
					check(true, "Provider "+p.ID, p.Binary+" found on PATH")
				default:
					warn("Provider "+p.ID, p.Binary+" not on PATH (employees using it will fail until it is installed)")
				}
			}
			for _, e := range []string{"code", "cursor", "zed"} {
				if _, err := exec.LookPath(e); err == nil {
					check(true, "Editor "+e, "found on PATH")
				} else {
					warn("Editor "+e, "not on PATH (the project “open in editor” action will show a copyable command instead)")
				}
			}
			if bad > 0 {
				return fmt.Errorf("%d check(s) failed", bad)
			}
			fmt.Println("\nAll checks passed.")
			return nil
		},
	}
}
