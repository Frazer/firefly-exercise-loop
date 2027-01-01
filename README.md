# Firefly exercise loop

Shows one exercise at a time. Press **Done** and it moves to the next, loops round the list, and reopens at the same place. Doing every exercise in one session adds a firefly to the bonus jar. A session stays open until six hours pass with no Done; Admin can change that. An exercise can have instructions, a video link and picture links.

Plain HTML, CSS and JavaScript. There is no server, no account and no build step.

## Run it

`npm start`, then open http://localhost:8000. What you save there stays at that address. Emails sent from there hold text to paste instead of a link, since a localhost link opens nowhere else.

To host it, upload these files to any HTTPS site, all in one folder:

`index.html`, `app.js`, `style.css`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`

GitHub Pages works too: Settings, Pages, deploy from the `main` branch. On GitHub's free plan that needs the repository to be public.

## What is saved, and where

Exercises, place, bonus jar and history stay in the browser's `localStorage` on that device. Clearing the browser's site data erases them, and a different web address starts empty. Pictures are not stored: an exercise keeps each picture's `https://` address, and the browser loads it from that site whenever the exercise shows. So pictures need a connection, and that site sees the request. On an iPhone or iPad, use Add to Home Screen: Safari can clear a site's storage after a week without a visit.

## Sending and importing

In **Admin**, **Email the exercises** opens the mail app with a link that holds the whole list. The list sits after the `#`, which browsers don't send to the web server. **Save as a file** makes `exercises.json` to attach instead, for lists too long for a link.

Opening the link, pasting the email or choosing the file shows what is different first:

- new exercises are added at the end
- changed ones offer both versions, with the newer one picked
- exercises only on this device stay
- history, place, bonus and list order are never sent or changed

Exercises are matched by id, then by name. Only `https://` video and picture links are kept, and the import screen names the sites that pictures load from.

## Test

`npm install`, then `npm test`.
