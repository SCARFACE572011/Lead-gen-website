---
title: "Small Business Website Accessibility Checklist"
description: "Test a small business website for keyboard access, form labels, image alt text, zoom, and contrast. Use one customer task to prioritize fixes."
slug: "small-business-website-accessibility-checklist"
date: "2026-12-04"
author: "LeadZipp Team"
category: "Playbooks"
keywords: ["small business website accessibility checklist", "website accessibility checks", "web accessibility audit checklist"]
readingTime: "4 min read"
cover: "/img/blog/small-business-website-accessibility-checklist.webp"
coverAlt: "Illustration of a designer testing a website with a keyboard and a phone at a desk"
excerpt: "Walk through a booking, quote, or contact flow. Find where a customer gets stuck and document the first fix you would make."
exampleSearch: "/search?zip=90026&category=Auto%20Shops&exactZip=true"
---

Start with one action a customer needs to take, such as booking a repair or requesting a quote. Open the site as a new visitor and try getting from the homepage to that action with a keyboard, at higher zoom, and on a narrow screen. A step that prevents someone from reaching the business goes at the top of your fix list.

## Run these seven accessibility checks

1. **Use the keyboard for the entire task.** Put the mouse aside. Use `Tab` and `Shift+Tab` to move between controls, `Enter` to open a link, and `Enter` or `Space` to activate a button. Check that you can open the mobile menu, reach each field, and leave any dialog. [W3C keyboard guidance](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html)
2. **Watch where focus goes.** Look for a visible outline or other clear indicator. The tab order should follow the task, and a sticky header or banner should leave the focused control visible. If you open and close a booking dialog, check that focus returns somewhere useful, such as the button that opened it. [W3C focus guidance](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
3. **Check form labels and errors.** A visitor should be able to identify each field after typing begins. Check that labels are connected to the corresponding fields. On an approved test site, try an invalid entry and check whether the error identifies the field and explains how to correct it. Stop before submitting forms on a live prospect site. [W3C forms tutorial](https://www.w3.org/WAI/tutorials/forms/)
4. **Review image alternatives.** Use short alt text to communicate what a meaningful photo or illustration adds. If a logo links home, its accessible name should convey that destination. Use empty alt text for purely decorative images. [W3C images tutorial](https://www.w3.org/WAI/tutorials/images/)
5. **Zoom and check a narrow layout.** At 200% zoom, look for clipped instructions and controls that disappear. Try a 320 CSS pixel viewport and see whether the main content wraps without sideways scrolling. Keep an eye on sticky elements that take up much of the available screen. [W3C guidance on resizing text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) · [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
6. **Measure text contrast.** Check the foreground and background of body text, links, field labels, and error messages. WCAG 2.2 AA specifies at least 4.5:1 for regular text and 3:1 for large text. Test over image backgrounds where the contrast can change. [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
7. **Check headings and link names.** Scan the headings to see whether they describe the page’s structure. Read each link on its own. A label such as “View repair services” gives people a destination before they activate it. [W3C easy checks](https://www.w3.org/WAI/test-evaluate/easy-checks/)

## Turn one finding into a clear fix

Record the page URL, test date, browser, and exact steps. Explain what the customer was trying to do, where they stopped, and what you want to retest after the change.

> **Illustrative finding.** On an appointment page, Tab reaches the date field and skips the button that opens the date picker. A keyboard user cannot choose a date. Make the calendar button keyboard-operable, then repeat the appointment flow from the start.

Fix issues that block booking or contacting the business first. Run an automated scan as a second check. It can flag common issues such as missing labels, and you still need to complete the customer task by hand. Use the [W3C evaluation tools guide](https://www.w3.org/WAI/test-evaluate/tools/) when planning a broader assessment.

## Practice on one local site

Try the example LeadZipp search for Auto Shops in Los Angeles ZIP 90026. Pick a listing with a website link, confirm it belongs to the shop, and walk through one appointment flow up to the point of submission. If you spot a barrier you can reproduce, use the [local web design client guide](/blog/how-to-get-web-design-clients) to turn your notes into a specific first message.
