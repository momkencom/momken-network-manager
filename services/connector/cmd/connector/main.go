package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/momkencom/momken-network-manager/services/connector/internal/health"
	"github.com/momkencom/momken-network-manager/services/connector/internal/mqtt"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	state := health.NewState("starting")
	server := &http.Server{Addr: "127.0.0.1:" + port, Handler: health.Handler(state), ReadHeaderTimeout: 5 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if os.Getenv("MQTT_BROKER_URL") == "" {
		state.Set("awaiting_certificate")
		log.Printf("connector %s installed; awaiting CA-issued client credentials and MQTT configuration", os.Getenv("MQTT_CONNECTOR_ID"))
	} else {
		config, err := mqtt.ConfigFromEnv()
		if err != nil {
			state.Set("configuration_error")
			log.Fatalf("connector MQTT configuration: %v", err)
		}
		config.OnState = state.Set
		go func() {
			if err := mqtt.Run(ctx, config); err != nil && !errors.Is(err, context.Canceled) {
				log.Printf("connector MQTT runtime stopped: %v", err)
				stop()
			}
		}()
	}

	go func() {
		log.Printf("connector health server listening on %s", server.Addr)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("connector health server: %v", err)
			stop()
		}
	}()
	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("connector shutdown: %v", err)
	}
}
