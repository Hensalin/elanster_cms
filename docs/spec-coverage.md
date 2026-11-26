# The 9-step workflow: what the code does today

Status: **Done**, **Partial**, **Missing**. Checked against the code and tests on 2026-11-26.

| # | Step of the workflow | Status | What exists | What is missing |
|---|---|---|---|---|
| 1 | Reference selection and analysis | Partial | Choose any reference in the gallery; real fonts, colours, sizes, radii, widths and section order are read from its live page; the model also sees its cover picture. | A box to paste any reference URL. The reference is never rendered, so its animation, interactions and phone layout are not analysed. Only one picture of it reaches the model. |
| 2 | AI design research (repos, libraries, tools) | Partial | 21 skill layers condensed from the design repositories (`skills.ts`); a catalog of 6 pinned MIT-style libraries (GSAP, ScrollTrigger, Lenis, Swiper, AOS, GLightbox) the plan chooses from and the CMS downloads into the site (`techcatalog.ts`). | Live research of GitHub at build time (the repositories are studied once and condensed, not searched per site). Bootstrap and Tailwind are not offered: they need a build step the CMS does not have. |
| 3 | Content understanding and adaptation | Done | The form, the old-website reader, the plan from the brief, per-section content, missing-facts rules. | |
| 4 | Design skill integration | Done | All skill layers in one cached system prompt; one shared foundation (styles, script, header, footer) so every page matches. | |
| 5 | Anti-AI-slop system | Partial | Rules in the prompts; photo safety filter; **new:** ten "AI look" checks (gradient text, glows, gradients, floating shapes, over-rounding, shadows everywhere, one card grid repeated, pills above headings, emoji icons, icon circles). | The checks only warn. There is no automatic "fix what the checks found" pass. |
| 6 | Website generation and development | Done | A working multi-page site: plan, foundation, pages, menu, links, forms and contact links bound to the client's details (`contactbind.ts`). | "As close as practical" depends on only seeing the cover picture. |
| 7 | Images and visual assets | Partial | The client's photos first, then church-safe free online photos with credits; picture AI exists in the editor. | The fresh build does not generate original images, and does not resize, crop or convert pictures. |
| 8 | Responsive design | Partial | Prompt rules for 360 to 1440; a rendered check at phone, tablet and desktop widths with screenshots (`rendercheck.ts`). | The rendered check needs Chrome or Edge on the machine, so it does not run on Vercel hosting. |
| 9 | Testing and quality assurance | Partial | File checks, rendered check (overflow, contrast, broken pictures, console errors), contact and brand checks, 13 automated tests in the repo. | No automatic fix loop; no comparison of the finished site with the reference; no performance or accessibility score (Lighthouse). |

## The four things that would close most of the gap
1. **A fix loop:** after the checks, one AI pass that receives the failed checks (and screenshots) and corrects only those files, then re-checks, at most twice.
2. **Compare with the reference:** render the reference and the new site, give both screenshots to the model, list the visual differences, feed them into the fix loop.
3. **Paste-a-URL reference** (public sites), with the same analysis.
4. **Image step:** resize and convert pictures, and let the build generate original images where no good photo exists.

## Added: separate prompts and the delivery report (second review)
Code in `backend/src/lib/prompts.ts` (text in `docs/separate-prompts.md`), `report.ts`, `fixloop.ts`.

| Item from the review | How it is covered | Prompt only, or checked by code? |
|---|---|---|
| Reference research (observed vs inferred, structured analysis) | Reference analysis prompt in the plan call | Prompt only. The reference is still read from its page facts and one cover picture. |
| Content inventory, missing information, targeted questions | Content research prompt; plan returns `missing`; shown as "Questions for the client" and in the report | Prompt, plus code shows the questions |
| GitHub and library research, licence rules | "Choosing skills" prompt; six pinned libraries in `techcatalog.ts` | Libraries are code. Live GitHub search is not built. |
| Skill and tool selection | "Choosing skills and resources" prompt | Prompt only |
| Content-to-design mapping | Mapping prompt; sections without facts removed | Prompt only |
| Images: subject, honesty, alt text | Images prompt in every page call; alt-text and missing-picture checks | Prompt, plus checks |
| Functional requirements | Functional prompt in foundation and pages; link, file and empty-link checks | Prompt, plus checks |
| Browser testing | Rendered check at three widths | Code (needs Chrome or Edge locally) |
| Structure and code quality | Architecture prompt; file reference check | Prompt, plus check |
| SEO and performance | SEO prompt; title, description, h1, language checks | Prompt, plus basic checks. No Lighthouse. |
| Visual comparison with the reference | not built | Missing |
| Final delivery report | `deliveryReport()` returned by the fresh-build job | Code |
| Not church-only | `siteTypeOf()` picks sections by business type (church, SaaS, agency, shop, portfolio, healthcare, restaurant, general) | Code. The master skills text still uses church examples. |

## Added: the agent that works with tools (third review)
`backend/src/lib/agent.ts` (tool-call loop for Anthropic and Gemini), `agentrefine.ts` (the tools and the rules), wired into the fresh build after the fix loop.
The agent can list and read files, write a file (rejected if it breaks the site's rules), run the full check, take a real screenshot at 390, 768 or 1440 px, and look at the reference's cover picture. It repeats until the checks pass or its steps run out, and its work is kept only if the checks improve. It needs Gemini or Anthropic (a free OpenAI-style model is skipped), and screenshots need Chrome or Edge on the machine. Tested with a scripted AI only; not yet run against a real model.
