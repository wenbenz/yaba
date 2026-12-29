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
	user := &model.User{
		ID:             uuid.New(),
		Username:       "user",
		Email:          sql.NullString{String: "user@example.com", Valid: true},
		EmailReminders: []yabav1.EmailReminder{yabav1.EmailReminder_EMAIL_REMINDER_CANCEL_BY},
	}
	require.NoError(t, database.CreateUser(t.Context(), pool, user))
	require.NoError(t, database.UpdateUser(t.Context(), pool, user)) // CreateUser doesn't store the email fields.

	cancelBy := time.Now().AddDate(0, 0, 7)

	for _, name := range []string{"Visa", "Amex"} {
		card := &model.PaymentMethod{
			ID:           uuid.New(),
			DisplayName:  name,
			CancelByDate: sql.NullTime{Time: cancelBy, Valid: true},
		}
		require.NoError(t, database.CreatePaymentMethod(ctxutil.WithUser(t.Context(), user.ID), pool, card))
	}

	date := cancelBy.Format("January 2, 2006")
	emails := []string{
		"user@example.com Visa: cancel by " + date,
		"user@example.com Amex: cancel by " + date,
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
