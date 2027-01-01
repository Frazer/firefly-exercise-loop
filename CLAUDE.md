# Firefly exercise loop

Plain HTML, CSS and JavaScript, no build step and no server. README.md says how it behaves.

- `app.js` holds everything: storage, the loop, drawing, admin, email and import. The data shape is in the comment at the top.
- Run: `npm start`, then http://localhost:8000. Test: `npm install`, then `npm test`.
- Changing the saved data: keep the `exercise-loop-v1` key readable, or convert it, so nobody loses their exercises or history.
- Imported lists are untrusted: put text on the page with `textContent`, and keep only `https://` video and picture links.
- `start` needs Python 3, which comes with Xcode's command line tools.
