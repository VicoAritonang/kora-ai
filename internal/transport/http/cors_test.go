package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"

	mw "github.com/koraai/koraai/internal/transport/http/middleware"
)

func TestLocalAcceptsBothLoopbackNames(t *testing.T) {
	h := mw.CORS(webOrigins("local", "http://localhost:3000")...)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {}))
	for origin, want := range map[string]string{
		"http://localhost:3000": "http://localhost:3000",
		"http://127.0.0.1:3000": "http://127.0.0.1:3000",
		"http://evil.example":   "",
		"http://localhost:3001": "",
	} {
		r := httptest.NewRequest("GET", "/api/v1/me", nil)
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != want {
			t.Errorf("origin %s: allow-origin %q, want %q", origin, got, want)
		}
	}
	// Outside local development the configured origin is the only one.
	if got := webOrigins("staging", "http://localhost:3000"); len(got) != 1 {
		t.Fatalf("staging origins = %v", got)
	}
}
