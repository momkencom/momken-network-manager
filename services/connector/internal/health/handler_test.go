package health

import ("net/http"; "net/http/httptest"; "testing")

func TestHealthzIsLiveBeforeMQTTIsReady(t *testing.T) {
 state := NewState("awaiting_certificate")
 recorder := httptest.NewRecorder()
 Handler(state).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,"/healthz",nil))
 if recorder.Code != http.StatusOK { t.Fatalf("health status = %d, want %d",recorder.Code,http.StatusOK) }
}
func TestReadyzRequiresOnlineMQTTConnection(t *testing.T) {
 state := NewState("awaiting_certificate")
 handler := Handler(state)
 recorder := httptest.NewRecorder()
 handler.ServeHTTP(recorder,httptest.NewRequest(http.MethodGet,"/readyz",nil))
 if recorder.Code != http.StatusServiceUnavailable { t.Fatalf("not-ready status = %d",recorder.Code) }
 state.Set("online")
 recorder = httptest.NewRecorder()
 handler.ServeHTTP(recorder,httptest.NewRequest(http.MethodGet,"/readyz",nil))
 if recorder.Code != http.StatusOK { t.Fatalf("ready status = %d",recorder.Code) }
}
