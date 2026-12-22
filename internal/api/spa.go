package api

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

// spa serves the embedded frontend with client-side-routing fallback to index.html.
func (s *Server) spa() http.Handler {
	files := http.FS(s.UI)
	fileServer := http.FileServer(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := path.Clean(r.URL.Path)
		if p == "/" {
			p = "/index.html"
		}
		if f, err := s.UI.Open(strings.TrimPrefix(p, "/")); err == nil {
			st, serr := f.Stat()
			_ = f.Close()
			if serr == nil && !st.IsDir() {
				if strings.HasPrefix(p, "/assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				} else {
					w.Header().Set("Cache-Control", "no-cache")
				}
				fileServer.ServeHTTP(w, r)
				return
			}
		}
		if strings.Contains(path.Base(p), ".") { // a missing asset, not an app route
			http.NotFound(w, r)
			return
		}
		index, err := fs.ReadFile(s.UI, "index.html")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(index)
	})
}
