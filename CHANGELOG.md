# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
The live site at https://farsha.org always runs `main`.

## [0.0.3] - 2026-12-06

More direct editing on the canvas, a smarter Design panel, more Dev Mode output, and a round of fixes and dependency updates.

### Added
- **Canvas**: show / hide guides (Ctrl+;) without hiding the rulers.
- **Canvas**: double-click a frame name to rename it.
- **Canvas**: show distances to the nearest layers while moving.
- **Canvas**: show distances to the nearest layers while resizing.
- **Canvas**: drag the corner radius dots of a rectangle or frame (not shown on sections).
- **Canvas**: drag the arc dots (start, end, inner ratio) of an ellipse.
- **Canvas**: drag the inner ratio dot of a star.
- **Canvas**: drag the padding and gap handles of an auto layout frame.
- **Canvas**: drag the colour stops of a linear gradient on the layer.
- **Canvas**: drag the colour stops of a radial gradient.
- **Canvas**: click the gradient line to add a colour stop, Alt+click a stop to remove it.
- **Canvas**: drag the centre of radial, angular and diamond gradients.
- **Canvas**: a picture dropped on a shape fills it.
- **Rulers**: numbers count from the selected layer's top-level frame.
- **Design panel**: eye to hide a fill or stroke without deleting it.
- **Design panel**: drag a number field label to scrub its value.
- **Design panel**: Shift and Alt with the arrow keys step number fields by 10 and 0.1.
- **Design panel**: type sums in number fields (100+20, *2).
- **Design panel**: Clip content checkbox on frames.
- **Design panel**: device size list for the Frame tool.
- **Colour**: the Hex field accepts 8 and 4 digit colours and sets the opacity too.
- **Colour**: a colour pasted over a selection becomes its fill.
- **Images**: a picture pasted with a shape selected fills the shape.
- **Images**: Place image with a shape selected fills the shape.
- **Export**: WEBP in the Export dialog.
- **Draw**: Marker and Highlighter tools.
- **Pen tool**: Shift keeps points and handles on 45 degree steps.
- **Point editing**: Shift keeps a dragged anchor or handle on 45 degree steps.
- **Text**: new text is named after its words.
- **Text**: the Text tool edits the text you click.
- **Text**: new text starts empty and is removed when left empty.
- **Text**: wrapped list lines hang under the item text.
- **Layers**: selecting a layer opens its folded parents and scrolls the row into view.
- **Layers**: right-click a layer row for the same menu as the canvas.
- **Layers**: fold the Pages list with the caret beside its title.
- **Layers**: new layers are numbered like Figma (Rectangle 1, Frame 2).
- **Layers**: Group and Frame selection number the new layer (Group 1, Frame 1).
- **Layers**: a copy of a top-level frame goes to the right of it.
- **Pages**: right-click a page for Rename, Duplicate page and Delete page.
- **Pages**: Move to page and Move to new page in the right-click menu and the Actions palette.
- **Right-click menu**: Select layer lists the layers under the pointer.
- **Right-click menu**: Flatten, Outline stroke, Flip, Copy link, Duplicate and Rename.
- **Right-click menu**: Select all and Show / hide UI on an empty canvas.
- **Editor**: Copy link to selection (Ctrl+L).
- **Editor**: zoom menu on the zoom percentage.
- **Editor**: drag the edge of a side panel to resize it.
- **Editor**: Offline badge beside the cloud button.
- **Editor**: a crash page with Reload instead of a blank screen.
- **Assets**: drag a component from Assets with a preview picture.
- **Dev Mode**: show the padding and gaps of a selected auto layout frame on the canvas.
- **Dev Mode**: CSS uses `var(--name, fallback)` for colours that follow a variable.
- **Dev Mode**: number variables are named in the CSS and the `:root` block.
- **Dev Mode**: number variables bound to padding are named in the code.
- **Dev Mode**: bulleted and numbered text becomes `ul` / `ol` lists.

### Fixed
- Drive saves again when the connection comes back.
- The web app manifest icon path works under `/app/`.

### Changed
- Dependency updates: Next.js 16.4.6, Vite 8.4, Vitest 5.1, Zustand 5.1, Sass 1.108, Fastify 5.12.8, Turbo 2.11.13 and `pnpm/action-setup` 6.
- The HANDOFF notes and the FEATURE_GAP rows (Stroke, Typography, Components, comments visibility) are up to date with these features.

## [0.0.2] - 2026-11-09

A big editor release: about 160 new editor features, a rebuilt site, and SEO and legal pages.

### Added
- **Shortcuts and search**: keyboard shortcuts cheat sheet (Ctrl+Shift+?) with search, grouped like the menu.
- **Shortcuts and search**: the Actions palette shows the last five actions you ran first.
- **Shortcuts and search**: search pages and layers by name in the Actions palette and jump to them.
- **Shortcuts and search**: Find next and previous shortcuts.
- **Shortcuts and search**: Delete and heal (Shift+Backspace) while editing a path.
- **Shortcuts and search**: zoom to previous and next frame (Shift+N / N), and zoom to 50% and 200%.
- **Shortcuts and search**: Enter on a selected text layer edits the text, Esc closes the Share dialog.
- **Preferences**: rename duplicated layers (Card 1 becomes Card 2).
- **Preferences**: keyboard zoom centres on the selection.
- **Preferences**: Ctrl+click opens the right-click menu.
- **Preferences**: smart quotes while typing in a text layer.
- **Preferences**: Ctrl+Alt+arrows rotate (1 degree, Shift 15).
- **Preferences**: flip objects while resizing by dragging a handle past the opposite side.
- **Preferences**: hide canvas UI during changes.
- **Preferences**: reduce motion.
- **View menu**: Minimize left bar and Toggle variables panel.
- **Menu**: Help with project links.
- **Layers**: filter layers by type.
- **Layers**: Shift+click selects a range, Ctrl+click toggles.
- **Layers**: Alt+click the eye to show only that layer, Alt+click a chevron to toggle the whole branch.
- **Layers**: drag across eyes and locks to change several layers.
- **Layers**: roles and keyboard navigation in the layers tree.
- **Pages**: duplicate a page with everything on it.
- **Pages**: reorder pages by dragging.
- **Shapes**: polygon sides, star points and ratio.
- **Shapes**: polygon and star corner radius.
- **Shapes**: ellipse arc, sweep and ratio.
- **Shapes**: Shift makes a square and Alt draws from the centre.
- **Strokes**: miter angle.
- **Strokes**: gradient strokes (linear and radial) with a paint type picker.
- **Strokes**: strokes on text layers.
- **Fills**: blend mode per fill.
- **Fills**: image adjustments (exposure, contrast, saturation, temperature, tint, highlights, shadows).
- **Fills**: tile and crop image modes.
- **Fills**: gradient handle on the canvas.
- **Fills**: text layers can have several fills.
- **Mask**: luminance mask type.
- **Colour picker**: HSB and CSS modes.
- **Effects**: drop shadow can show behind transparent areas.
- **Text**: decoration style (solid, dotted, wavy).
- **Text**: small caps in Text case.
- **Text**: OpenType features.
- **Text**: colour per range of characters.
- **Selection**: resize several layers at once.
- **Selection**: resize a turned layer by its handles.
- **Selection**: rotate several layers together, and flipping several layers flips them about the selection centre.
- **Selection**: dropping layers on a frame moves them into it, or out to the page.
- **Selection**: Shift keeps a dragged layer on one line.
- **Selection**: groups scale what is inside when resized.
- **Selection**: Ctrl+D after an Alt+drag copy repeats the same move.
- **Snapping**: smart guides while resizing.
- **Snapping**: equal spacing guides while moving.
- **Snapping**: snap to the pixel grid.
- **Snapping**: layers snap to the column and row edges and to the lines of layout grids.
- **Rulers**: double-click a guide to type its exact position.
- **Constraints**: clickable diagram.
- **Auto layout**: grid columns.
- **Auto layout**: min and max width and height (size limits).
- **Auto layout**: reorder children by dragging.
- **Auto layout**: first on top canvas stacking.
- **Auto layout**: text baseline alignment for rows.
- **Auto layout**: include strokes in layout.
- **Design panel**: edit position, size, opacity, radius and fill for several layers.
- **Design panel**: edit stroke, effects, font size, font weight and text style buttons for several layers.
- **Rename layers**: dialog for a multi-selection (pattern, numbering, find and replace).
- **Components**: description on a main component, shown in Assets.
- **Components**: swap instance picker.
- **Components**: push changes to the main component.
- **Components**: copying an instance keeps its layer overrides, and switching variants keeps overrides.
- **Components**: Create component makes one component per selected layer.
- **Components**: dashed component set frame on the canvas.
- **Assets**: search components by name, description or variant.
- **Assets**: drag a component onto the canvas.
- **Assets**: right-click a component to go to its main component.
- **Assets**: folders from names.
- **Styles**: effect styles, grid styles and stroke styles.
- **Styles**: rename effect and grid styles in place.
- **Styles**: folders and stroke styles in the Styles list.
- **Variables**: several collections, each with its own modes.
- **Variables**: aliases and groups by name.
- **Variables**: scopes for colour and number variables.
- **Variables**: explicit mode per frame, and switch to next variable mode moves every collection.
- **Variables**: export and import as JSON.
- **Prototype**: named flows, one Present button per flow, and a flow picker in the Present screen.
- **Prototype**: Set variable, Set variable mode, Conditional (with several conditions), Change to and media controls actions.
- **Prototype**: Move in, Move out, Push, Slide in and Slide out transitions.
- **Prototype**: background colour and scale options (fit, fill, 100%) for Present.
- **Prototype**: R restarts Present, and a click on nothing flashes the hotspots.
- **Dev Mode**: box model (border and padding) in the inspector.
- **Dev Mode**: SwiftUI, Jetpack Compose, UIKit, Android XML, Vue and Flutter code.
- **Dev Mode**: component code snippets.
- **Dev Mode**: Ready for dev list and dev resources links.
- **Dev Mode**: click a measurement or colour to copy it.
- **Dev Mode**: copyable Typography, Auto layout and Effects sections.
- **Dev Mode**: CSS writes outside strokes as `outline`, centred strokes as `border` plus `outline`.
- **Dev Mode**: CSS writes text strokes as `-webkit-text-stroke`, gradient text with `background-clip` and gradient strokes on the border box.
- **Export**: contents only for a frame.
- **Export**: iOS and Android presets.
- **Sharing and files**: a link that opens on the selected layer.
- **Sharing and files**: copy embed code for view-only links.
- **Sharing and files**: drop a `.farsha` file on the canvas to open it.
- **Versions and offline**: save an automatic version every ten minutes of editing.
- **Versions and offline**: a description for a saved version.
- **Versions and offline**: the editor opens offline after the first visit (service worker and web app manifest).
- **Site**: privacy policy and terms of service pages.
- **Site**: features and Figma alternative pages.
- **Site**: SEO metadata, sitemap, Open Graph and Twitter cards, and a generated social image.
- **Site**: consent-based analytics with cookie settings.
- **Site**: social links as icon buttons in the footer.
- **Site**: updated roadmap and compare sections.

### Changed
- The site styles moved to SCSS with BEM blocks.
- The layers list draws only the rows in view and text widths are cached.
- The README has a star history chart.

### Fixed
- Boolean operations keep ellipse arcs, rounded polygons and rounded stars as their real outline.
- Keyboard focus stays on the selected layer row after the list scrolls.
- The compare table keeps its rainbow border fixed while it scrolls sideways on small screens.

## [0.0.1] - 2026-11-04

First public release of Farsha, a free and open source, Figma-like design tool that runs in the browser.

### Added
- The design editor with Figma's names, shortcuts and panels, saving `.farsha` files to your own Google Drive (no backend).
- Dev Mode with code generation, and share links.
- The landing site at https://farsha.org and a starter file that opens on a fresh canvas.
- Open source project files: contributing guide, code of conduct, security policy, support guide, issue and pull request templates, CI, Dependabot, CODEOWNERS and EditorConfig.

### Notes
- Google sign-in is not public yet because the Google Cloud project is not published. Drive saving stays off for visitors until then.

[0.0.3]: https://github.com/Dolytro/farsha/compare/v0.0.2...v0.0.3
[0.0.2]: https://github.com/Dolytro/farsha/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/Dolytro/farsha/releases/tag/v0.0.1
