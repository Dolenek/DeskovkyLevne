package http

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
	"tlamasite/apps/api-go/internal/snapshots"
)

func writePublicResult(
	w http.ResponseWriter, r *http.Request, maxAge, stale int, err error, payload any,
) {
	if err != nil {
		writeServiceError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", fmt.Sprintf("public, max-age=%d, stale-while-revalidate=%d", maxAge, stale))
	writeJSON(w, http.StatusOK, payload)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	encodedPayload, err := json.Marshal(payload)
	if err != nil {
		http.Error(w, "internal server error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(append(encodedPayload, '\n'))
}

func writeServiceError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, snapshots.ErrProductNotFound):
		writeErrorCode(w, r, http.StatusNotFound, "not_found", "product not found")
	case errors.Is(err, context.DeadlineExceeded):
		writeErrorCode(w, r, http.StatusGatewayTimeout, "timeout", "request timed out")
	case errors.Is(err, context.Canceled):
		writeErrorCode(w, r, http.StatusRequestTimeout, "request_canceled", "request canceled")
	default:
		writeErrorCode(w, r, http.StatusInternalServerError, "internal_error", "internal server error")
	}
}

func writeValidationError(w http.ResponseWriter, r *http.Request, err error) {
	writeErrorCode(w, r, http.StatusBadRequest, "validation_error", err.Error())
}

func writeErrorCode(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	payload := map[string]string{"error": message}
	if code != "" {
		payload["code"] = code
	}
	if requestID := middleware.GetReqID(r.Context()); requestID != "" {
		payload["request_id"] = requestID
	}
	writeJSON(w, status, payload)
}
