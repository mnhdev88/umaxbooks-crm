-- "Sequence 1 - Share the demo": new "your demo is ready" copy.
-- Already applied to production on 2026-12-05; safe to re-run.
update email_templates set
subject = '{{first_name}}, your {{business_name}} demo is ready!',
updated_at = now(),
html_body = $html$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{{first_name}}, your {{business_name}} demo is ready!</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f2f2;font-family:Arial,sans-serif;">

<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f2f2f2;">
  <tr>
    <td align="center" style="padding:28px 12px;">

      <table width="580" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;width:100%;background-color:#ffffff;border-radius:6px;border:1px solid #dddddd;">

        <!-- Header -->
        <tr>
          <td style="background-color:#ffffff;padding:22px 36px 14px;border-bottom:2px solid #1db886;border-radius:6px 6px 0 0;">
            <span style="font-size:18px;font-weight:700;color:#1a1a2e;font-family:Arial,sans-serif;">Novelio</span><span style="font-size:18px;font-weight:400;color:#1db886;font-family:Arial,sans-serif;"> Technologies</span>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:28px 36px 8px;">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#222222;font-family:Arial,sans-serif;">Hi {{first_name}},</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">I&rsquo;m excited to show you this! We spent time getting to know <strong>{{business_name}}</strong> and built a demo with one question in mind. What would make someone looking for what you offer say, &ldquo;Wow, that&rsquo;s exactly what I need!&rdquo; and ask you for a quote?</p>
          </td>
        </tr>

        <!-- Demo link (button when an approved demo exists, otherwise ask them to reply) -->
        <tr>
          <td style="padding:0 36px 24px;">
            {{#demo_url}}
            <a href="{{demo_url}}" style="display:inline-block;background-color:#1db886;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,sans-serif;padding:12px 28px;border-radius:6px;">Take a look at your demo &#9656;</a>
            <p style="margin:10px 0 0;font-size:12px;color:#888888;font-family:Arial,sans-serif;word-break:break-all;">Demo: <a href="{{demo_url}}" style="color:#1db886;text-decoration:none;">{{demo_url}}</a></p>
            {{/demo_url}}
            {{^demo_url}}
            <p style="margin:0;font-size:14px;color:#555555;font-family:Arial,sans-serif;border-left:3px solid #1db886;padding:10px 14px;background-color:#f3fbf8;">Reply to this email and I&rsquo;ll send you the demo link.</p>
            {{/demo_url}}
          </td>
        </tr>

        <tr>
          <td style="padding:0 36px 8px;">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">You put a lot of care into your business. Your website should work just as hard for you! Could it become a little money machine for your business? I&rsquo;d love to show you what I have in mind.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Got 10 minutes this week for a quick call? I can&rsquo;t wait to hear what you think!</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">{{agency_name}} | <a href="tel:{{agent_phone}}" style="color:#888888;text-decoration:none;">{{agent_phone}}</a></p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="mailto:{{agent_email}}" style="color:#1db886;text-decoration:none;">{{agent_email}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
              <a href="https://noveliotech.com" style="color:#1db886;text-decoration:none;">noveliotech.com</a>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background-color:#f5f5f5;padding:12px 36px;border-top:1px solid #e5e5e5;border-radius:0 0 6px 6px;">
            <p style="margin:0;font-size:11px;color:#bbbbbb;text-align:center;font-family:Arial,sans-serif;">
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website demo for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>$html$
where name = 'Sequence 1 - Share the demo';
