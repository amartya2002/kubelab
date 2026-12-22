package api

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/psylog/relay/internal/apperr"
	"github.com/psylog/relay/internal/clusters"
	"github.com/psylog/relay/internal/ids"
	"github.com/psylog/relay/internal/store"
	"strings"
)

func (s *Server) mountClusters(r chi.Router) {
	r.Get("/clusters", s.get(func(c *Ctx) (any, error) {
		rows, err := c.Q().ListClusterConnections(c.R.Context(), c.WID())
		if err != nil {
			return nil, err
		}
		items := make([]clusterConnectionView, 0, len(rows))
		for _, row := range rows {
			items = append(items, safeCluster(row))
		}
		return map[string]any{"items": items}, nil
	}))
	r.Post("/clusters/provision", s.post(s.provisionKindCluster))
	r.Delete("/clusters/{id}", s.act(s.deleteCluster))
}

func (s *Server) provisionKindCluster(c *Ctx) (any, error) {
	var body struct {
		Name    string `json:"name" validate:"required,min=1,max=63"`
		Runtime string `json:"runtime"`
	}
	if err := c.Bind(&body); err != nil {
		return nil, err
	}
	runtime := clusters.Runtime(strings.TrimSpace(body.Runtime))
	if runtime == "" {
		runtime = clusters.RuntimePodman
	}
	created, err := s.Kind.Create(c.R.Context(), clusters.CreateConfig{Name: strings.TrimSpace(body.Name), Runtime: runtime})
	if err != nil {
		return nil, apperr.New(503, "CLUSTER_PROVISIONING_FAILED", err.Error())
	}
	row, err := c.S.DB.W.CreateClusterConnection(c.R.Context(), store.CreateClusterConnectionParams{
		ID: ids.New("clu"), WorkspaceID: c.WID(), Name: created.Name, ProviderID: "kind", SafetyClass: "disposable",
		ContextName: created.Context, Endpoint: "kind://" + created.Name, EncryptedKubeconfig: nil, CreatedBy: c.P.User.ID,
		Runtime: string(runtime),
	})
	if err != nil {
		rollbackCtx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		defer cancel()
		_ = s.Kind.Delete(rollbackCtx, created.Name, runtime)
		return nil, err
	}
	return map[string]any{"cluster": safeCluster(row), "context": created.Context, "status": "ready"}, nil
}

func (s *Server) deleteCluster(c *Ctx) (any, error) {
	args := store.GetClusterConnectionForDeletionParams{WorkspaceID: c.WID(), ID: c.Param("id")}
	cluster, err := c.Q().GetClusterConnectionForDeletion(c.R.Context(), args)
	if err != nil {
		return nil, notFoundIf(err, "Cluster connection")
	}
	if cluster.Status == "deleted" {
		return map[string]any{"deleted": true, "cluster": safeCluster(cluster)}, nil
	}
	if cluster.ProviderID != "kind" || cluster.SafetyClass != "disposable" {
		return nil, apperr.Forbidden("Only KubeLab-managed disposable Kind clusters can be deleted here.")
	}
	runtime := clusters.Runtime(cluster.Runtime)
	if runtime != clusters.RuntimeDocker && runtime != clusters.RuntimePodman {
		return nil, apperr.Invalid("The cluster runtime was not recorded, so KubeLab cannot safely select which Kind cluster to delete.")
	}
	if cluster.Status == "active" {
		reserved, reserveErr := c.S.DB.W.BeginClusterConnectionDeletion(c.R.Context(), store.BeginClusterConnectionDeletionParams{WorkspaceID: c.WID(), ID: cluster.ID})
		if errors.Is(reserveErr, sql.ErrNoRows) {
			openLabs, countErr := c.Q().CountOpenLabSessionsForCluster(c.R.Context(), store.CountOpenLabSessionsForClusterParams{WorkspaceID: c.WID(), ClusterConnectionID: &cluster.ID})
			if countErr != nil {
				return nil, countErr
			}
			if openLabs > 0 {
				return nil, apperr.Conflict("Clean up every lab session on this cluster before deleting it.")
			}
			// Another delete request may have reserved this cluster in the meantime.
			cluster, err = c.Q().GetClusterConnectionForDeletion(c.R.Context(), args)
			if err != nil {
				return nil, err
			}
			if cluster.Status == "deleted" {
				return map[string]any{"deleted": true, "cluster": safeCluster(cluster)}, nil
			}
			if cluster.Status != "deleting" && cluster.Status != "deleted" {
				return nil, apperr.Conflict("Cluster state changed while deletion was starting. Retry the request.")
			}
		} else if reserveErr != nil {
			return nil, reserveErr
		} else {
			cluster = reserved
		}
	}
	if cluster.Status != "deleting" {
		return nil, apperr.Conflict("Cluster is not available for deletion in its current state.")
	}
	ctx, cancel := context.WithTimeout(c.R.Context(), 2*time.Minute)
	defer cancel()
	if err := s.Kind.Delete(ctx, cluster.Name, runtime); err != nil {
		return nil, apperr.New(503, "CLUSTER_DELETE_FAILED", err.Error())
	}
	retired, err := c.S.DB.W.MarkClusterConnectionDeleted(c.R.Context(), store.MarkClusterConnectionDeletedParams{WorkspaceID: c.WID(), ID: cluster.ID})
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		retired, err = c.Q().GetClusterConnectionForDeletion(c.R.Context(), args)
		if err != nil {
			return nil, err
		}
		if retired.Status != "deleted" {
			return nil, apperr.Conflict("Cluster was removed but its connection record is still being finalized. Retry the request.")
		}
	}
	return map[string]any{"deleted": true, "cluster": safeCluster(retired)}, nil
}

type clusterConnectionView struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	ProviderID  string `json:"providerId"`
	SafetyClass string `json:"safetyClass"`
	ContextName string `json:"contextName"`
	Endpoint    string `json:"endpoint"`
	Runtime     string `json:"runtime,omitempty"`
	Status      string `json:"status"`
	CreatedAt   string `json:"createdAt"`
	UpdatedAt   string `json:"updatedAt"`
}

func safeCluster(row store.ClusterConnection) clusterConnectionView {
	return clusterConnectionView{ID: row.ID, Name: row.Name, ProviderID: row.ProviderID, SafetyClass: row.SafetyClass, ContextName: row.ContextName, Endpoint: row.Endpoint, Runtime: row.Runtime, Status: row.Status, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt}
}

var _ = store.ClusterConnection{}
