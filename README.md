# mindsightly

A blindfolded practice page. It shows one large triangle, circle, or square in red, blue, or yellow. Press start, put on a blindfold during the countdown, and wait for the tone. Say what you sense, then tap the screen or press space to hear the answer. Tap or press space again for the next shape. Tap End, or press Escape, to finish. The same shape can come up twice.

Angular 22, standalone components, signals, and zoneless change detection. Vitest for unit tests. Sass, with the same dark UI tokens as Wayve.

## Setup

```bash
npm i
npm run dev
```

Open `http://localhost:4200/`.

```bash
npm test
npm run build
```

The production build is written to `dist/mindsightly/browser`. `public/CNAME` is copied there for GitHub Pages (`mindsightly.jordanluyke.com`).

```bash
npm run deploy
```

Deploy builds that folder and pushes it to `gh-pages`. The first run creates the branch. It does not switch your current branch.
