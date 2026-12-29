// Package email sends plain-text email.
package email

import (
	"fmt"
	"mime"
	"net/smtp"
	"time"
)

// Sender sends through an SMTP server that needs no login, such as a relay.
type Sender struct {
	Addr string
	From string
}

func (s Sender) Send(to, subject, body string) error {
	// Q-encoding also keeps line breaks in the subject from adding headers.
	msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nDate: %s\r\n"+
		"MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n%s",
		s.From, to, mime.QEncoding.Encode("utf-8", subject), time.Now().Format(time.RFC1123Z), body)

	if err := smtp.SendMail(s.Addr, nil, s.From, []string{to}, []byte(msg)); err != nil {
		return fmt.Errorf("failed to send email: %w", err)
	}

	return nil
}
