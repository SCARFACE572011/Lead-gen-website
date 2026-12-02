import nodemailer from 'nodemailer'

const sender = 'leadzipllc@gmail.com'

export function createLeadZippMailer() {
  const from = { name: 'LeadZipp', address: sender }
  const localPort = Number(process.env.LEADZIPP_LOCAL_SMTP_PORT)
  if (process.env.NODE_ENV !== 'production' && Number.isInteger(localPort) && localPort > 0 && localPort <= 65535) {
    const transporter = nodemailer.createTransport({
      host: '127.0.0.1',
      port: localPort,
      secure: false,
    })
    return { from, transporter }
  }

  if (process.env.GMAIL_USER?.trim().toLowerCase() !== sender || !process.env.GMAIL_APP_PASSWORD) {
    return null
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: sender, pass: process.env.GMAIL_APP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  return { from, transporter }
}
