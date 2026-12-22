package handlers

import (
	"fmt"
	"github.com/jackc/pgx/v5/pgxpool"
	"net/http"
	"yaba/internal/auth"
	"yaba/internal/rpc"
	"yaba/web"
)

func BuildServerHandler(pool *pgxpool.Pool) (http.Handler, error) {
	mux := http.NewServeMux()

	mux.Handle("/api/health", http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("pong"))
	}))
	mux.Handle("/api/register", auth.CreateNewUserHandler(pool))
	mux.Handle("/api/login", auth.VerifyUserHandler(pool))
	mux.Handle("/api/logout", auth.NewLogoutHandler(pool))

	mux.Handle("/api/export/expenditure", auth.NewAuthRequired(exportExpenditureHandler(pool)))

	mux.Handle("/api/", http.NotFoundHandler())

	mux.Handle("/rpc/", rpc.NewHandler(pool))

	assets, err := web.Assets()
	if err != nil {
		return nil, fmt.Errorf("could not load ui assets: %w", err)
	}

	mux.Handle("/", web.Handler(assets))

	var h http.Handler = mux

	h = &auth.SessionInterceptor{
		Pool:        pool,
		Intercepted: h,
	}

	return h, nil
}
