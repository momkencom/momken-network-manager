package health

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHandlerReturnsHealthDocument(t *testing.T) {
	recorder := httptest.NewRecorder()
	Handler().ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusOK)
	}
	if got := recorder.Header().Get("Content-Type"); got != "application/json" {
		t.Fatalf("content type = %q, want application/json", got)
	}
	if got := recorder.Body.String(); got != `{"status":"ok","service":"mnm-connector"}` {
		t.Fatalf("body = %q", got)
	}
}
