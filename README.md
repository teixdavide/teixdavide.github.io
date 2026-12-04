# teixdavide.github.io

Personal site: plain HTML, CSS and JavaScript, no build step. GitHub Pages serves it from `main`.

## Pages

| Page | File |
|---|---|
| Home (intro with the project planets) | `index.html` |
| About me and contact | `about.html` |
| Experience | `experience.html` |
| Formula Student | `formula-student.html` |
| MSc thesis | `msc-thesis.html` |
| BSc thesis | `bsc-thesis.html` |
| Projects | `projects.html` |
| Education | `education.html` |

## Preview locally

Browsers block JavaScript modules on a double-clicked file, so serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Common edits

| To change | Edit |
|---|---|
| Any text | the page's `.html` file |
| The menu | the `<nav>` block, which is repeated at the top of every `.html` file |
| Colours | the `:root` variables at the top of `css/site.css` (the 3D scenes read them too) |
| Add a project | copy one `<article class="project-card">` block in `projects.html` and give it a new `id`; `data-planet` is its colour, `data-short` its label. The home page builds a planet for it automatically |
| CV content | `cv/content.tex` only; both layouts read it |
| Photo | replace `assets/photo.jpg` and `cv/photo.jpg` |

## Rebuild the CVs

```bash
cd cv
tectonic cv-single.tex    # one column, no photo
tectonic cv-sidebar.tex   # two columns, with photo
```

## Files

- `js/main.js`: menu button, typed headline, scroll effects, card tilt, piano keys and bookshelf on the About page, loads the 3D scenes when they come near the screen
- `js/scenes/`: `planets.js` (home), `pointcloud.js` (BSc thesis), `skidpad.js` (MSc thesis), shared code in `base.js` and `car.js`
- `vendor/three.min.js`: Three.js r187, stored here so the site makes no outside requests (licence in `vendor/three.LICENSE`)
