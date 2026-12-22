# Building the code

```shell
make dev     # Postgres in Docker, Go server on :9222, web/ Vite on :5173 (hot reload)
make ui      # build the UI into web/dist
make build   # compile the binary; embeds whatever is in web/dist
make test    # Go + UI tests
```

Local dev needs a `db_password.txt` (see README Quick Start). Open http://localhost:5173; Vite proxies `/api` and `/rpc` to the Go server.

# Docker

## Building the docker image

You can build the YABA docker image by running the following command in the project root directory:
```shell
make docker
```


You may consider the following flags for debugging
```shell
docker build --tag wenbenz/yaba --progress plain --no-cache .
```

The `Dockerfile` configures the image to bind bind to port 9222.

## Publishing a release

To publish a versioned Docker image, create and push a git tag. The CI workflow will automatically build and push `wenbenz/yaba:<version>` to Docker Hub.

```shell
git tag v1.0.0
git push origin v1.0.0
```

YABA does not ship deployment manifests. Run the published image with `docker-compose.yml` or your own Kubernetes manifests/Helm chart.

# DB Migrations

This project uses [go-migrate](https://github.com/golang-migrate/migrate) to manage migrations.
To run migrations, you'll to be able to connect to the postgres instance using a connection string.

```shell
# build a connection string
export POSTGRES_USER="yaba"
export POSTGRES_PASSWORD=$(cat db_password.txt)
export POSTGRES_URL="postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:5432/yaba?sslmode=disable"
```

Apply all migrations by running
```shell
migrate -database ${POSTGRES_URL} -path migrations up
```

Apply a single migration
```shell
migrate -database ${POSTGRES_URL} -path migrations up 1
```

Roll back a single migration
```shell
migrate -database ${POSTGRES_URL} -path migrations down 1
```

## Adding database migrations

To create a migration, run
```shell
migrate create -ext sql -dir migrations -seq MIGRATION_NAME
```

Then fill in the generated SQL files in `migrations`.

## Protobuf / Connect

Requires the [buf CLI](https://buf.build/docs/installation).

1. Edit protos under `proto/yaba/v1/`.
2. Run `make proto` (`buf generate` using BSR remote plugins).
3. Commit the generated `gen/` and `web/src/gen/` code.

After changing deps in `buf.yaml`, run `buf dep update`.

CI runs `buf lint` and a check that the committed generated code is up to date. There is no `buf breaking` check: the UI and API ship together and have no external callers, so wire compatibility between versions does not matter.
