-- 121_email_sequence_templates.sql
-- Seeds the 8-step "Email sequence" (from Email sequence.docx) as email templates.
-- Placeholders map to lib/email.ts fillPlaceholders:
--   [First Name] -> {{first_name}}, [Business Name] -> {{business_name}},
--   [DEMO LINK] -> {{demo_url}} (inside {{#demo_url}}...{{/demo_url}}), [Your Name] -> {{agent_name}}.
-- The doc's free-text slots ([specific goal or issue], [service/contact details/next step])
-- have no lead field, so those lines are reworded to read naturally when auto-sent.
-- Idempotent: skips any template whose name already exists.

INSERT INTO email_templates (name, subject, html_body)
SELECT v.name, v.subject, v.html_body
FROM (VALUES
  ('Sequence 1 - Share the demo',
   'A website preview for {{business_name}}',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>A website preview for {{business_name}}</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Thanks for speaking with me. Following our conversation, I put together a website preview for <strong>{{business_name}}</strong> to make the discussion more concrete.</p>
          </td>
        </tr>

        <!-- Preview link (button when an approved demo exists, otherwise ask them to reply) -->
        <tr>
          <td style="padding:0 36px 24px;">
            {{#demo_url}}
            <a href="{{demo_url}}" style="display:inline-block;background-color:#1db886;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,sans-serif;padding:12px 28px;border-radius:6px;">View the preview &#9656;</a>
            <p style="margin:10px 0 0;font-size:12px;color:#888888;font-family:Arial,sans-serif;word-break:break-all;">Preview: <a href="{{demo_url}}" style="color:#1db886;text-decoration:none;">{{demo_url}}</a></p>
            {{/demo_url}}
            {{^demo_url}}
            <p style="margin:0;font-size:14px;color:#555555;font-family:Arial,sans-serif;border-left:3px solid #1db886;padding:10px 14px;background-color:#f3fbf8;">Reply to this email and I&rsquo;ll send you the preview link.</p>
            {{/demo_url}}
          </td>
        </tr>

        <tr>
          <td style="padding:0 36px 8px;">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">I created it using information about your business that&rsquo;s publicly available online. I may have made some assumptions, so please treat it as a draft. We can change the colours, content, images, layout, or any specific details you&rsquo;d like. There&rsquo;s no obligation to proceed.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">When you have a moment, let me know what you would change.</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 2 - Website traffic',
   'A website can be live without getting visitors',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>A website can be live without getting visitors</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">A website doesn&rsquo;t automatically bring visitors. People still need a way to find it, such as search, useful content, referrals, or advertising.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Do you know where your website visitors currently come from?</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 3 - Search indexing',
   'Have you checked whether your key pages are indexed?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Have you checked whether your key pages are indexed?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">A page being online doesn&rsquo;t necessarily mean it appears in Google or Bing. And being indexed doesn&rsquo;t guarantee a high ranking or traffic.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Have you checked your important pages in Google Search Console or Bing Webmaster Tools?</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 4 - Website purpose',
   'What should a visitor do next?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>What should a visitor do next?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Each important page should help visitors find what they came for and take a clear next step&mdash;such as calling, booking, or requesting a quote.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Does the preview make that next step clear for your customers?</p>
          </td>
        </tr>

        <!-- Preview link (button when an approved demo exists, otherwise ask them to reply) -->
        <tr>
          <td style="padding:0 36px 24px;">
            {{#demo_url}}
            <a href="{{demo_url}}" style="display:inline-block;background-color:#1db886;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,sans-serif;padding:12px 28px;border-radius:6px;">View the preview &#9656;</a>
            <p style="margin:10px 0 0;font-size:12px;color:#888888;font-family:Arial,sans-serif;word-break:break-all;">Preview: <a href="{{demo_url}}" style="color:#1db886;text-decoration:none;">{{demo_url}}</a></p>
            {{/demo_url}}
            {{^demo_url}}
            <p style="margin:0;font-size:14px;color:#555555;font-family:Arial,sans-serif;border-left:3px solid #1db886;padding:10px 14px;background-color:#f3fbf8;">Reply to this email and I&rsquo;ll send you the preview link.</p>
            {{/demo_url}}
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 5 - Mobile experience',
   'Have you tried the preview on your phone?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Have you tried the preview on your phone?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">A site can look good on a computer but be difficult to use on a phone. Try finding your services, your contact details, or how to get in touch in the preview.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Is it easy to read and use?</p>
          </td>
        </tr>

        <!-- Preview link (button when an approved demo exists, otherwise ask them to reply) -->
        <tr>
          <td style="padding:0 36px 24px;">
            {{#demo_url}}
            <a href="{{demo_url}}" style="display:inline-block;background-color:#1db886;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,sans-serif;padding:12px 28px;border-radius:6px;">View the preview &#9656;</a>
            <p style="margin:10px 0 0;font-size:12px;color:#888888;font-family:Arial,sans-serif;word-break:break-all;">Preview: <a href="{{demo_url}}" style="color:#1db886;text-decoration:none;">{{demo_url}}</a></p>
            {{/demo_url}}
            {{^demo_url}}
            <p style="margin:0;font-size:14px;color:#555555;font-family:Arial,sans-serif;border-left:3px solid #1db886;padding:10px 14px;background-color:#f3fbf8;">Reply to this email and I&rsquo;ll send you the preview link.</p>
            {{/demo_url}}
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 6 - Enquiry follow-up',
   'What happens after someone contacts you?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>What happens after someone contacts you?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">A clear form or phone number helps visitors get in touch. The next step matters too: who responds, and how quickly?</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">What usually happens after a new enquiry reaches your business?</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 7 - Measuring results',
   'What would make the website successful for you?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>What would make the website successful for you?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Traffic alone doesn&rsquo;t show whether a website is helping the business. You might also track calls, form enquiries, bookings, and qualified leads.</p>
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">Which result would matter most to you?</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>'),
  ('Sequence 8 - Close the loop',
   'Should I leave the preview with you?',
   '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Should I leave the preview with you?</title>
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
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">I shared the preview for <strong>{{business_name}}</strong> based on our conversation.</p>
          </td>
        </tr>

        <!-- Preview link (button when an approved demo exists, otherwise ask them to reply) -->
        <tr>
          <td style="padding:0 36px 24px;">
            {{#demo_url}}
            <a href="{{demo_url}}" style="display:inline-block;background-color:#1db886;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,sans-serif;padding:12px 28px;border-radius:6px;">View the preview &#9656;</a>
            <p style="margin:10px 0 0;font-size:12px;color:#888888;font-family:Arial,sans-serif;word-break:break-all;">Preview: <a href="{{demo_url}}" style="color:#1db886;text-decoration:none;">{{demo_url}}</a></p>
            {{/demo_url}}
            {{^demo_url}}
            <p style="margin:0;font-size:14px;color:#555555;font-family:Arial,sans-serif;border-left:3px solid #1db886;padding:10px 14px;background-color:#f3fbf8;">Reply to this email and I&rsquo;ll send you the preview link.</p>
            {{/demo_url}}
          </td>
        </tr>

        <tr>
          <td style="padding:0 36px 8px;">
            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444444;font-family:Arial,sans-serif;">If you&rsquo;d like to explore it, tell me one thing you&rsquo;d change. If now isn&rsquo;t the right time, that&rsquo;s completely fine too.</p>
          </td>
        </tr>

        <!-- Signature -->
        <tr>
          <td style="padding:0 36px 28px;border-top:1px solid #eeeeee;">
            <p style="margin:16px 0 12px;font-size:15px;color:#444444;font-family:Arial,sans-serif;">Best,</p>
            <p style="margin:0 0 2px;font-size:14px;color:#222222;font-weight:600;font-family:Arial,sans-serif;">{{agent_name}}</p>
            <p style="margin:0 0 12px;font-size:13px;color:#888888;font-family:Arial,sans-serif;">Business Growth Team | Novelio Technologies</p>
            <p style="margin:0;font-size:13px;color:#555555;font-family:Arial,sans-serif;">
              <a href="tel:{{agent_phone}}" style="color:#555555;text-decoration:none;">{{agent_phone}}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;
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
              Novelio Technologies &nbsp;|&nbsp; noveliotech.com &nbsp;|&nbsp; About the website preview for {{business_name}}.
            </p>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>

</body>
</html>')
) AS v(name, subject, html_body)
WHERE NOT EXISTS (SELECT 1 FROM email_templates t WHERE t.name = v.name);
