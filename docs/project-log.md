# Quant Lab project log

This is a curated record of decisions and completed work from our project conversations. It is meant for collaborators and does not reproduce the private chat transcript. New entries should be added alongside future source changes; there is currently no unattended chat-to-GitHub sync.

## Vision and structure

- Build a quantitative finance learning game with a company selector, user-weighted market and company scenarios, live-changing Monte Carlo output, contextual explanations, and a forecast journal.
- Organize the site into Game, Learning, Market, Algorithm, Math, Source Code, and Data & Connections sections.
- Teach Brownian motion, SDEs, Itô calculus, Markov processes, Monte Carlo simulation, and Black–Scholes while distinguishing an equity forecast from an option price.
- Make the app educational and transparent enough to support research, without presenting a simulation as a reliable trading signal or executing trades.

## Modeling decisions

- The game forecasts **stock returns and prices** under explicit assumptions. Black–Scholes appears in a separate hypothetical European-options sandbox. It prices under a risk-neutral measure and is not used as a direct stock-price predictor.
- Scenarios affect drift and volatility through illustrative, capped coefficients. Sliders begin at a neutral midpoint. The model uses exact GBM steps, antithetic common random numbers, and 252 trading days per year.
- For available historical series, volatility comes from up to 252 pre-origin log returns. Drift combines a raw historical estimate with a conservative prior and is capped. These choices are documented in the Math section and source.
- A forecast can be frozen before a historical replay. The journal then compares its distribution with subsequently revealed data using proper scoring and interval coverage. A single result is not evidence that a model is calibrated.

## Data and product behavior

- Company selection automatically requests the latest completed daily Yahoo Finance chart bars through the server adapter. Yahoo's public chart endpoint is unofficial and may be unavailable or rate-limited; the site displays source and error states.
- An optional server-only Alpha Vantage key supports another price adapter and news. CSV import remains available. Keys are never placed in browser code or this repository.
- Historical replay separates information available at the selected origin from later prices. The future close must not leak into the forecast before the reveal.
- The site includes bundled archived teaching series and clearly labels illustrative inputs where live history is unavailable.
- The Forecast journal saves rounds across reloads in the same browser. Users can export a JSON backup and import it later, including on another device. There is no account-based sync; browser storage may be cleared.
- Evaluated rounds appear in an overall leaderboard and per-stock summary using CRPS improvement over each round's unchanged baseline. The journal shows how selected slider assumptions affected that run's score in a one-factor neutralization check. These are model sensitivity results, not causal explanations of the market move.

## Repository and collaboration

- `math190-final-project` is the shared public source repository for the website, algorithms, tests, and this log.
- Future project decisions and substantive implementation changes can be summarized here when code is updated. Automatic verbatim archiving of chat messages is not configured.

## Version checkpoints

- **V1** is the deployed website before position sizing. Its Site version and source commit are recorded in [versions.md](versions.md).
- **V2** adds an interactive practice-budget position-sizing lab: a dollar allocation and whole-share estimate, modeled 5th-percentile loss constraint, CRRA utility across stock/cash weights, lower-drift sensitivity band, and dollar outcomes after a historical reveal. The game keeps prediction quality and allocation outcome separate.
- A user can enter the proposed stock purchase directly (for example, $1 million in AAPL) and choose a one-month or one-year horizon. The simulation reports expected, median, and central 80% dollar outcomes; the entered amount updates the practice budget if necessary. Historical Yahoo requests cover enough time after a replay origin for a one-year outcome when observations are available.
- The V2 sizing calculation is conditional on an estimated single-stock distribution and does not include other holdings, liabilities, taxes, live execution, or a complete suitability assessment.
- The later V2 teaching update uses the dated source close as the starting share price for new simulations, keeps earlier index-100 journal records readable, and explains Monte Carlo percentiles, parameters, and sizing controls through focusable popups. The reading order is stock/horizon → assumptions → price scenarios → dollar decision → lock/reveal or later evaluation.
- An optional 1–30 year holding card analytically extends the same μ and σ without scoring or saving it as a game forecast. Long-horizon outputs assume the same GBM parameters persist, which is a strong and increasingly fragile assumption.

## Open research questions

- Decide whether the primary score should emphasize predictive distribution quality, decisions after costs, or both.
- Validate data licensing, corporate-action treatment, point-in-time availability, and out-of-sample performance before using outputs for personal investment decisions.
- Consider richer return models only after measuring whether they improve replay scores over the current GBM baseline.

## Portfolio and navigation update

- Built a correlated two-to-five-stock portfolio simulator using aligned daily returns, covariance-based dependence, 20% correlation shrinkage, and a separate independent-stock aggregate for comparison. Added a shared hypothetical event shock and retained cash as any unallocated weight.
- Added a one-time event shock to the single-stock game and locally saved Bull/Bear scenario comparisons against a fixed baseline. Game drafts now survive an ordinary reload in the same browser.
- Reorganized the website into an introductory tutorial, game, portfolio, stock calculator, research/market, algorithm, math, code, and data pages. Assumptions now sit beside the graph on wide screens; more detailed material is collapsed or in tooltips.
- Added 6-month, 2-year, and 5-year horizons, with explicit long-horizon limitations. The Stock Calculator shows inflation-adjusted purchasing power using a user-supplied future inflation assumption.
- Added a best-effort Yahoo recent-news adapter and surfaced failures transparently. A direct endpoint check returned HTTP 429, so the Research page links to Yahoo Finance when automatic headlines are blocked. No point-in-time historical Yahoo news feed is claimed.

## November 24, 2026 — guided walkthrough and usability fixes

Reviewed historical, future, and portfolio modes in the live site. Built an interactive first-page illustration tied to the same model as the game, direct mode-aware start buttons, and a live factor effect card. Fixed the default option strike validation, portfolio budget increment, archive flash during live loading, mobile scenario layout, and duplicated independent-stock explanation. The journal now separates price-based and legacy index rounds, explains skill signs, and offers per-run removal with Undo. These changes preserve the model's illustrative calibration and do not turn the results into validated investment forecasts.
## November 25, 2026 — Replay controls, scoring, and index comparison

- Added a top-level New replay button and opened all factor groups by default while keeping their collapse controls.
- Added a results scorecard dialog with a stated win rule based on median accuracy versus the unchanged baseline and middle-80% coverage. The journal's CRPS score remains available as a separate distribution measure.
- Added Yahoo S&P 500 (`^GSPC`) history for the actual historical-replay comparison and a separately labeled modeled S&P 500 median for the portfolio forecast.
- Increased long-horizon slider sensitivity to annual drift with a bounded rule using the chosen horizon, pre-origin volatility, and fixed stock profile. The math documentation and Python reference now show the rule; it remains an illustrative scenario assumption.

## November 29, 2026 — Logo cleanup

- Replaced the sidebar’s combined “ql” badge with a single “q” mark and matched the browser icon to it. Exported a high-resolution PNG outside the repository for presentation slides.
- Corrected the mark to a normal Arial lowercase q and fixed the Worker’s SVG content type after the first logo asset failed to display.


## December 3, 2026 — Navigation and research orientation

- Reordered the main navigation to Start, Research, Portfolio game, Simulation game, Stock calculator, and More.
- Added a Math learning button at the top of Research. More groups the Math, Algorithm, and Source Code destinations while retaining their direct URLs.
- Preserved the V3 snapshot for backtracking.

## December 3, 2026 — Start page portfolio shortcut

- Added a Build a portfolio button before Start a historical round on the Start page. It opens portfolio mode.

## December 3, 2026 — Game screen copy cleanup

- Removed repeated replay and data-load explanations, redundant chart footer text, and duplicate source metadata from the simulation screen. Kept the slider baseline guidance, price/date, warnings, labels, and detailed price source behind its disclosure.
- Removed repeated Yahoo dates and model caveats from portfolio results. Kept key assumptions in collapsible sections and preserved visible warnings for stale data and long horizons.

## December 9, 2026 — Start page annotations

- Rebuilt the Start hero with the requested Quant Lab introduction and removed its three launch buttons.
- Shortened the walkthrough, removed the two marked explanatory notes, labeled the interactive equation “The Math,” and moved the math overview ahead of mode selection.
- Renamed the walkthrough and mode heading, replaced the footer’s right-side copy with jsaran@stanford.edu, and refreshed the palette to navy and light blue.

## December 9, 2026 — Portfolio instructions and navigation

- Increased portfolio mode from five to ten distinct stocks, with the matching limit in saved settings and model validation.
- Replaced the portfolio subtitle with an Instructions popup explaining weights, cash, horizons, sliders, and results. Removed marked explanatory copy from Research and the sidebar and retitled the More page.
- Placed Simulation game above Portfolio game in the main navigation.

## December 10, 2026 — Simulation page copy

- Replaced the simulation introduction with a walkthrough of replay, metrics, and later modes.
- Moved slider baseline guidance into the Shape your assumptions tooltip and removed the separate instruction box.
- Removed the collapsed price-source row from the simulation page. Data settings and data-load warnings remain available.

## December 10, 2026 — Research search

- Added a compact search control beside the selected company and a source-linked result panel that appears only after a query. New queries and company changes clear the previous result.
- Connected SEC company facts, GDELT article search, a larger query-filtered Yahoo headline feed, and optional Alpha Vantage news. Sources report their own availability; current news is excluded from historical replay and SEC facts are limited by filing date.
- Replaced the decorative Curiosity Compounds sidebar note with a simpler layout.

## December 10, 2026 — Sourced research answers

- Added direct, source-linked answers for daily stock-price moves and approximate company market capitalization using completed Yahoo Finance closes and SEC-reported shares outstanding. Existing SEC company facts answer supported filing questions.
- Added Google News RSS publisher links alongside GDELT, Yahoo Finance, and optional Alpha Vantage results. Unsupported questions return source links rather than a guessed answer, with direct Google News, Reuters, and Wall Street Journal coverage searches if feeds are unavailable. Results cap each provider's coverage and retain three additional Yahoo Finance headlines, or a direct Yahoo news link when headlines cannot load.
- Historical replay answers use only prices and SEC facts available by the replay origin; current news remains hidden.

## December 10, 2026 — Navigation, help, and stock choices

- Expanded the stock picker from 42 to 100 distinct companies across 11 sectors. Portfolio rounds continue to accept 2–10 holdings selected from that catalog.
- Renamed the three main navigation items, updated Start page copy, and made the mode buttons fill their control.
- Positioned help popups within the visible browser window and removed the extra portfolio S&P 500 explanation.
- Added a compact interactive invitation and a short slider highlight to the Start page demo.

## December 10, 2026 — Research flow and Start demo

- Amplified only the Start-page slider demonstration so the default factor moves its modeled ending median from roughly 102 to 108 across the slider. Labeled the demonstration as amplified; the game model is unchanged.
- Moved the always-visible Research search below the company actions. The corner search icon jumps to the field, and completed results scroll into view.
- Added a Research-only Historical/Forward switch beside Yahoo headlines. Historical search uses a dated origin and withholds current headlines without changing a game round.
- Placed a regular Google search immediately below every answer, followed by source links. Historical Google queries include a before-date filter and a warning about possible later updates.

## December 10, 2026 — Portfolio replay and interface cleanup

- Added Historical replay and Forward lab to Portfolio Mode. Replay uses shared dates across the selected holdings, fits the model only through the chosen origin, and reveals the actual weighted buy-and-hold value and S&P 500 after the forecast is locked. Forecast and unchanged-baseline median errors are shown. Two- and five-year replay needs sufficient shared history; the forward simulation remains available.
- Added a direct link from the portfolio slider setting to Stock Simulator. Moved Stock Calculator into More, removed two long calculator notes, and placed slider help in a click-to-open overlay above the surrounding panels.

## December 10, 2026 — Replay assumption breakdown

- The Stock Simulator result dialog now summarizes the overall shift in annual drift, annual volatility, and predicted median from the unchanged baseline.
- It highlights the three changed sliders with the largest modeled parameter effects. For each, a same-seed simulation with only that slider reset to 50% shows its effect on the forecast median, median error, and full-distribution CRPS for the revealed outcome. Additional changed sliders have a compact parameter breakdown. The comparison describes sensitivity within this model, not causal evidence about market events.

## December 10, 2026 — Five-percent replay win rule

- Historical Stock Simulator rounds now win when the predicted ending median differs from the actual ending value by at most 5% of that actual value. The scorecard shows the percentage error and target. Interval coverage, CRPS, and the unchanged baseline remain diagnostics, rather than win requirements.

## December 10, 2026 — Editable follow-up rounds

- Closing a historical Stock Simulator scorecard now releases the view lock, keeps the chosen stock, date, horizon, sliders, and event shock, and hides the actual path so a revised forecast can be locked. The previously scored run stays in the journal.
- Historical Portfolio Mode now has a scorecard with the 5% median accuracy rule, baseline and interval checks, matched S&P 500 return, and dollar contributions by holding. Stock and portfolio result dialogs also show dated company, sector, and market headlines when retrieved, plus source and date-filtered search links. The interface distinguishes reported events from proven causes.
- Replaced replay date picker/dropdown controls with typed `YYYY-MM-DD` dates in Stock Simulator and Portfolio Mode. Input validation rejects impossible or future dates; Portfolio Mode resolves market holidays and weekends to the preceding eligible shared close.
- Added the revealed chart to both historical scorecard dialogs above their metrics, so the actual result and S&P 500 comparison remain visible while scoring. Updated median-line hover copy to the current dark blue color and made Enter apply typed replay dates.
- Saved the prior published Site version 34 as GitHub tag `v4` before changing portfolio economics. Portfolio company sliders now scale with stock-weight concentration; adverse macro and market-structure assumptions blend historical correlations toward a common shock. The new Economics page under More documents the μ, σ, covariance, portfolio volatility, and beta distinctions.
- Returning to Stock Simulator from Portfolio Mode or another page also opens the sliders for editing, including after a locked forward forecast.
- Changed the published Site address to `quant-lab.korporatemonkee3.chatgpt.site` and updated the repository's live-site link.
