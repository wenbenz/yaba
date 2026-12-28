# Yet Another Budgeting App (YABA)
![BuildStatus](https://img.shields.io/github/actions/workflow/status/wenbenz/yaba/build.yml)
[![codecov](https://codecov.io/gh/wenbenz/yaba/graph/badge.svg?token=SXZB119QHO)](https://codecov.io/gh/wenbenz/yaba)

Tracking spending is a pain. Most budgeting tools require manual input of each
transaction, and budget labels don't always line up with credit card labels.
Financial information is also deeply personal, and with data concerns these
days, it's difficult to trust that the data will be stored with the level of
care that is warranted. This is why YABA was created. YABA intends to solve
these problems by:
- offering a budgeting tool that can be self-hosted
- creating features that enable users to define speding categories and track
spending over time
- display the credit card reward categories of actual spending to find the best
credit card for the budget
- reduce manual input by adding PDF imports and automatic assignments for
similar transactions.

## Quick Start
Create a password file.
```shell
echo "POSTGRES PASSWORD HERE" > db_password.txt
```

Pull docker image (replace `latest` with a specific [release tag](https://github.com/wenbenz/yaba/releases) for a pinned version).
```shell
docker pull wenbenz/yaba:latest
```

Start containers.
```shell
docker compose up
```

### Email reminders
Users can opt in, on their profile page, to an email 30 days before a card's cancel-by date and each anniversary of it.
To enable sending, set these on the server:

| Variable | Example | |
|---|---|---|
| `SMTP_ADDR` | `smtp-relay:25` | An SMTP server that needs no login. No email is sent if unset. |
| `SMTP_FROM` | `yaba@example.com` | The sender's address. |
