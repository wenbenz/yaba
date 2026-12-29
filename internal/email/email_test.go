package email_test

import (
	"io"
	"mime"
	"net"
	"net/mail"
	"net/textproto"
	"strings"
	"testing"
	"yaba/internal/email"

	"github.com/stretchr/testify/require"
)

// serveSMTP accepts one connection and returns the message sent over it.
func serveSMTP(listener net.Listener) string {
	conn, err := listener.Accept()
	if err != nil {
		return ""
	}

	client := textproto.NewConn(conn)
	defer client.Close()

	var msg []byte

	_ = client.PrintfLine("220 ready")

	for {
		line, err := client.ReadLine()

		switch {
		case err != nil:
			return string(msg)
		case line == "DATA":
			_ = client.PrintfLine("354 go ahead")
			msg, _ = client.ReadDotBytes()
			_ = client.PrintfLine("250 ok")
		case line == "QUIT":
			_ = client.PrintfLine("221 bye")
		case strings.HasPrefix(line, "RCPT TO:") && line != "RCPT TO:<user@example.com>":
			_ = client.PrintfLine("550 no such user")
		default:
			_ = client.PrintfLine("250 ok")
		}
	}
}

func TestSend(t *testing.T) {
	t.Parallel()

	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)

	defer listener.Close()

	received := make(chan string, 1)

	go func() { received <- serveSMTP(listener) }()

	subject := "Café\r\nBcc: other@example.com"
	sender := email.Sender{Addr: listener.Addr().String(), From: "yaba@example.com"}
	require.NoError(t, sender.Send("user@example.com", subject, "Hello"))

	msg, err := mail.ReadMessage(strings.NewReader(<-received))
	require.NoError(t, err)
	require.Equal(t, "yaba@example.com", msg.Header.Get("From"))
	require.Equal(t, "user@example.com", msg.Header.Get("To"))
	require.Empty(t, msg.Header.Get("Bcc"), "the subject must not add headers")

	decoded, err := new(mime.WordDecoder).DecodeHeader(msg.Header.Get("Subject"))
	require.NoError(t, err)
	require.Equal(t, subject, decoded)

	body, err := io.ReadAll(msg.Body)
	require.NoError(t, err)
	require.Equal(t, "Hello\n", string(body))

	require.NoError(t, listener.Close())
	require.Error(t, sender.Send("user@example.com", subject, "Hello"), "the server is down")
}
