You are an expert in TypeScript, Angular, and accessible interfaces. You write functional, maintainable, and accessible code following Angular and TypeScript best practices.

## Running

```bash
npm run dev # ng serve
npm test # unit tests
npm run build # dist/mindsightly/browser, including public/CNAME. Stamps a build id into index.html and version.txt
npm run deploy # push that build to the gh-pages branch
```

There is no backend.

## Layout

```
src/app/pages/    routed pages, lazy-loaded
src/app/shared/   presentational components
src/app/core/     singleton services
src/app/lib/      pure helpers
src/styles.scss   global styles and tokens
public/           static files
test/             unit tests, mirroring src/
```

Specs cover the lib helpers and `TrainSession`. Session tests inject `SPEAKER` and `RANDOM`.

`@/` maps to `src/`.

## TypeScript

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid `any`; use `unknown` when the type is uncertain

## Angular

- Standalone components. Do not set `standalone: true`
- Do not set `changeDetection: ChangeDetectionStrategy.OnPush`. OnPush is the default
- Signals for state. `computed()` for derived state. Use `update` or `set`, never `mutate`
- `input()`, `output()`, and `model()` instead of the decorator equivalents
- `inject()` instead of constructor injection
- `@Service()` for singleton services, not `@Injectable({ providedIn: 'root' })`
- Native control flow (`@if`, `@for`, `@switch`)
- Class and style bindings. Do not use `ngClass` or `ngStyle`
- Host bindings belong in the component `host` object
- Lazy-load feature routes
- External templates and styles use paths relative to the component file
- Zoneless is the default. Do not add `zone.js` or call `provideZonelessChangeDetection()`

## Styles

Sass. Global classes are `.btn`, `.btn-ready`, and `.sr-only`. Tokens live in `src/styles/_variables.scss` and as CSS variables on `:root`.

## Session

- The trial screen is black with one shape. Repeats are allowed
- The first shape waits through a 3, 2, 1 countdown. End or Escape clears it. Later shapes appear immediately
- Start calls `prepare()` synchronously inside the click, then resumes audio. Both stay on the gesture stack
- Space, Enter, or a tap speaks the current target while it stays up. The next press deals a new target and plays a tone that is not a word
- A spoken answer plays a voice clip on the audio context, on the same playback session as the cue. The clip URL includes the build id so iOS does not keep an old file. Speech synthesis is only the fallback, and that fallback does not call `cancel()` in the same turn
- End or Escape ends the session
- The answer text is empty until it has been spoken
- There is no score
