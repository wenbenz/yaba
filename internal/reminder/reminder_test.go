package reminder_test

import (
	"database/sql"
	"errors"
	"testing"
	"time"
	yabav1 "yaba/gen/yaba/v1"
	"yaba/internal/ctxutil"
	"yaba/internal/database"
	"yaba/internal/model"
	"yaba/internal/reminder"
	"yaba/internal/test/helper"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

var errSend = errors.New("relay is down")

func TestRun(t *testing.T) {
	t.Parallel()

	pool := helper.GetTestPool()

	// The UI stores local midnight, which is 05:00 UTC in Toronto.
	today := time.Now().UTC().Truncate(24 * time.Hour).Add(5 * time.Hour)
	dates := map[string]sql.NullTime{
		"no date":    {},
		"yesterday":  {Time: today.AddDate(0, 0, -1), Valid: true},
		"today":      {Time: today, Valid: true},
		"in 30 days": {Time: today.AddDate(0, 0, 30), Valid: true},
		"in 31 days": {Time: today.AddDate(0, 0, 31), Valid: true},
	}

	for username, reminders := range map[string][]yabav1.EmailReminder{
		"in":  {yabav1.EmailReminder_EMAIL_REMINDER_CANCEL_BY},
		"out": nil,
	} {
		user := &model.User{
			ID:             uuid.New(),
			Username:       username,
			Email:          sql.NullString{String: username + "@example.com", Valid: true},
			EmailReminders: reminders,
		}
		require.NoError(t, database.CreateUser(t.Context(), pool, user))
		require.NoError(t, database.UpdateUser(t.Context(), pool, user)) // CreateUser doesn't store the email fields.

		for name, date := range dates {
			card := &model.PaymentMethod{ID: uuid.New(), DisplayName: name, CancelByDate: date}
			require.NoError(t, database.CreatePaymentMethod(ctxutil.WithUser(t.Context(), user.ID), pool, card))

			if name == "in 30 days" { // A reminder for an earlier date doesn't count.
				require.NoError(t, database.SetRemindedFor(t.Context(), pool, card.ID, today.AddDate(-1, 0, 0)))
			}
		}
	}

	emails := []string{
		"in@example.com today: cancel by " + today.Format("January 2, 2006"),
		"in@example.com in 30 days: cancel by " + today.AddDate(0, 0, 30).Format("January 2, 2006"),
	}

	for _, run := range []struct {
		name    string
		sendErr error
		want    []string
	}{
		{"a failed send does not stop the others", errSend, emails},
		{"failed sends are retried", nil, emails},
		{"sent emails are not repeated", nil, nil},
	} {
		var sent []string

		reminder.Run(t.Context(), pool, func(to, subject, _ string) error {
			sent = append(sent, to+" "+subject)

			return run.sendErr
		})
		require.ElementsMatch(t, run.want, sent, run.name)
	}
}
