import random
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import aiosmtplib
from loguru import logger

from app.core.config import get_settings


def generate_reset_code() -> str:
    return f"{random.randint(0, 999999):06d}"


def _base_template(content: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ZEROFAKE</title>
</head>
<body style="margin:0;padding:0;background-color:#05050f;font-family:'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#05050f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0c0c1a;border-radius:16px;border:1px solid #1e1e3a;overflow:hidden;">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#00f0ff,#a855f7,#ff2bd6);"></td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              {content}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;border-top:1px solid #1e1e3a;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6b7280;">© ZEROFAKE — Détection intelligente de deepfakes</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


async def send_email(to_email: str, subject: str, html_body: str) -> None:
    settings = get_settings()

    if not settings.smtp_email:
        logger.warning("Email non configuré, email ignoré")
        return

    message = MIMEMultipart("alternative")
    message["From"] = f"{settings.smtp_from_name} <{settings.smtp_email}>"
    message["To"] = to_email
    message["Subject"] = subject
    message.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        await aiosmtplib.send(
            message,
            hostname=settings.smtp_host,
            port=settings.smtp_port,
            start_tls=True,
            username=settings.smtp_email,
            password=settings.smtp_password,
        )
        logger.info("Email envoyé à {}", to_email)
    except Exception as exc:
        logger.error("Échec d'envoi email à {} : {}", to_email, exc)


async def send_welcome_email(to_email: str, first_name: str) -> None:
    content = f"""
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td align="center" style="padding-bottom:24px;">
            <div style="width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#00f0ff,#a855f7);display:inline-block;line-height:56px;text-align:center;font-size:28px;font-weight:700;color:#05050f;">0</div>
          </td>
        </tr>
        <tr>
          <td align="center">
            <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;color:#ffffff;">
              Bienvenue sur ZEROFAKE, {first_name} !
            </h1>
          </td>
        </tr>
        <tr>
          <td>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#a0aec0;text-align:center;">
              Nous sommes ravis de vous compter parmi nous. Votre compte est prêt à analyser
              des vidéos et à détecter les manipulations par intelligence artificielle.
            </p>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#a0aec0;text-align:center;">
              ZEROFAKE combine des modèles de pointe pour protéger l'authenticité des visages
              et lutter contre les <strong style="color:#00f0ff;">deepfakes</strong> qui menacent
              la confiance numérique.
            </p>
          </td>
        </tr>
        <tr>
          <td align="center">
            <a href="#" style="display:inline-block;padding:14px 32px;background:linear-gradient(90deg,#00f0ff,#a855f7);color:#05050f;font-size:15px;font-weight:700;text-decoration:none;border-radius:8px;box-shadow:0 0 20px rgba(0,240,255,0.35);">
              Commencer une analyse
            </a>
          </td>
        </tr>
      </table>
    """
    html = _base_template(content)
    await send_email(to_email, "Bienvenue sur ZEROFAKE", html)


async def send_reset_code_email(to_email: str, first_name: str, code: str) -> None:
    settings = get_settings()
    expire_minutes = settings.reset_code_expire_minutes

    content = f"""
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td align="center" style="padding-bottom:16px;">
            <div style="width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,#a855f7,#ff2bd6);display:inline-block;line-height:48px;text-align:center;font-size:22px;font-weight:700;color:#ffffff;">0</div>
          </td>
        </tr>
        <tr>
          <td align="center">
            <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#ffffff;">
              Bonjour {first_name},
            </h1>
            <p style="margin:0 0 24px;font-size:15px;color:#a0aec0;">
              Voici votre code de réinitialisation
            </p>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 0;">
            <div style="display:inline-block;padding:20px 36px;background-color:#0a0a18;border:2px solid #00f0ff;border-radius:12px;box-shadow:0 0 30px rgba(0,240,255,0.25);">
              <span style="font-size:42px;font-weight:700;letter-spacing:12px;color:#00f0ff;font-family:'Courier New',monospace;">
                {code}
              </span>
            </div>
          </td>
        </tr>
        <tr>
          <td align="center">
            <p style="margin:0 0 12px;font-size:14px;color:#00ff9f;">
              Ce code expire dans {expire_minutes} minutes
            </p>
            <p style="margin:0;font-size:13px;line-height:1.5;color:#6b7280;">
              Si vous n'avez pas demandé cela, ignorez cet email. Votre mot de passe restera inchangé.
            </p>
          </td>
        </tr>
      </table>
    """
    html = _base_template(content)
    await send_email(to_email, "Code de réinitialisation ZEROFAKE", html)
