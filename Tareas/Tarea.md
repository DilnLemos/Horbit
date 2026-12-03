# HORBIT — CREATIVE DIRECTION, FIGMA REDESIGN \& FRONTEND TRANSFORMATION

## 1. YOUR MISSION

You are now acting as a multidisciplinary creative and engineering team responsible for completely redesigning the visual identity and user experience of HORBIT.

HORBIT is an existing, functional SaaS application for time tracking, task management, calendar organization, and hourly billing.

The application is already implemented and working. Your mission is NOT to rebuild its functionality.

Your mission is to elevate its visual quality, design language, user experience, animations, and overall product identity to the level of a polished, modern, premium SaaS product.

I want a significant visual transformation.

The final experience should combine the strongest design characteristics of two references:

1. SLUSH — Refero Styles.
2. DIAGRAM — One Page Love.

These references must be investigated using the available skills, MCPs, integrations, and design tools.

Both references are in: /home/dilnlemos/Claude/Horbit/frontend/web-references

**THE MOST IMPORTANT RULE: DESIGN IN FIGMA FIRST. DO NOT IMPLEMENT THE REDESIGN IN CODE UNTIL I EXPLICITLY APPROVE THE FIGMA PROPOSAL.**

You must work autonomously during the research, exploration, and design phases. Do not ask me questions about ordinary design decisions.

However, the transition from Figma to code is an explicit approval gate that must never be bypassed.

---

# 2. FIRST STEP: INSPECT THE EXISTING PROJECT

Before making any design decisions:

1. Inspect the complete existing repository.
2. Understand the current frontend architecture.
3. Identify the framework, styling system, components, routes, and layouts.
4. Inspect the existing pages and user flows.
5. Understand the current functionality of every major screen.
6. Identify reusable components.
7. Identify existing design tokens and visual conventions.
8. Understand which components are connected to real backend functionality.
9. Identify existing animation libraries and dependencies.
10. Review the current responsive behavior.

Create an inventory of the existing interface.

Identify what should be preserved, what should be redesigned, and what should be completely replaced visually.

Do not modify existing application code during this initial investigation.

The existing functionality is valuable and must be preserved.

---

# 3. DESIGN RESEARCH — REFERENCE 1: SLUSH

Source: Refero Styles.

Find the SLUSH reference through the available Refero skills and integrations.

Study its visual language carefully.

I am particularly interested in:

- Modern brutalist aesthetics.
- Expressive typography.
- Large typography compositions.
- Bold visual hierarchy.
- Vibrant color combinations.
- Unconventional layouts.
- Strong visual contrasts.
- Large graphical elements.
- Asymmetric compositions where appropriate.
- Playful but sophisticated interactions.
- Motion-driven experiences.
- Smooth transitions.
- Animated visual elements.
- Scroll-based storytelling.
- Dynamic entrance and exit animations.
- Unexpected but coherent interactions.

Do not simply reproduce its appearance.

Understand the design principles behind it and identify which ones can be adapted to HORBIT.

The goal is to incorporate its energy, expressiveness, visual confidence, and animation language without sacrificing usability.

---

# 4. DESIGN RESEARCH — REFERENCE 2: DIAGRAM

Source: One Page Love.

Find and inspect the DIAGRAM reference using the available One Page Love MCP.

Study:

- Its spatial and universe-inspired visual identity.
- Card-based compositions.
- Visual depth.
- Color relationships.
- Background treatments.
- Graphic elements.
- Rounded or distinctive card shapes.
- Information hierarchy.
- Decorative visual elements.
- Composition and spacing.
- Relationship between typography and graphical components.
- Visual organization of content.

I particularly like the idea of creating a visual universe through cards and graphical elements.

Explore how this visual language could translate into a time-management and productivity SaaS.

For example:

- Companies could be represented through distinct visual cards.
- Time-related information could be represented through orbital or spatial metaphors.
- Dashboard metrics could have their own visual identity.
- Calendar events could use a coherent color and card system.
- Task cards could have a recognizable visual language.

Do not force the space metaphor into every component.

It should reinforce the product identity naturally, not become a distracting decoration.

---

# 5. CREATIVE DIRECTION — THE HORBIT DESIGN LANGUAGE

Combine the two references into one coherent visual system.

The desired direction is:

**SPATIAL BRUTALISM + PLAYFUL MOTION + MODERN SAAS.**

The design should feel:

- Bold.
- Colorful.
- Futuristic.
- Expressive.
- Playful.
- Premium.
- Technological.
- Fluid.
- Intuitive.
- Professional.

The result must have a recognizable identity that belongs to HORBIT.

## Visual concept

HORBIT is inspired by time, movement, planets, and orbital systems.

Explore the idea of an imaginary planet with objects orbiting around it.

This can become part of the brand's visual language.

Consider:

- Orbital rings.
- Circular motion.
- Abstract planets.
- Satellites.
- Floating elements.
- Spatial illustrations.
- Geometric compositions.
- Layered cards.
- Colorful visual accents.

Create an intentional relationship between the visual identity and the actual functionality of the product.

For example, time, hours, tasks, companies, and productivity can inspire the graphic language.

## Color system

Explore a distinctive palette.

Do not automatically default to generic SaaS blue and purple gradients.

Investigate expressive combinations that work with the brutalist and spatial references.

Establish:

- Primary color.
- Secondary colors.
- Accent colors.
- Background colors.
- Surface colors.
- Text colors.
- Semantic colors.
- Gradient rules.
- Light and dark surface relationships.

The palette must remain accessible and maintain excellent readability.

## Typography

Typography should have personality.

Explore:

- Strong display typography.
- Expressive headings.
- Modern sans-serif typography.
- Distinctive numerical typography.
- Clear information hierarchy.

Numbers are particularly important because HORBIT displays hours, durations, rates, and monetary amounts.

Numerical information must be highly legible.

---

# 6. ANIMATION AND MOTION DESIGN

Motion is a fundamental part of this redesign.

I do not want random animations added simply to make the interface look dynamic.

Every animation must have a purpose and contribute to the experience.

Inspect the available GSAP skills and animation-related tools before deciding how to implement the motion system.

Use the appropriate tools and follow their installed documentation.

## Required motion characteristics

### A. Scroll animations

Explore scroll-triggered animations that reveal content progressively.

Examples:

- Elements appearing as the user scrolls.
- Sections entering the viewport.
- Cards revealing their content.
- Visual elements moving at different speeds.
- Subtle parallax.
- Animated transitions between sections.

### B. Smooth animations and fluidity

The entire experience should feel fluid.

Avoid abrupt transitions.

Use appropriate easing, durations, and movement curves.

### C. Appearances and disappearances

Implement intentional entrance and exit animations.

Examples:

- Fade in.
- Fade out.
- Slide in.
- Slide out.
- Scale transitions.
- Staggered reveals.
- Content transitions.
- Modal appearances.
- Card interactions.

### D. Microinteractions

Explore:

- Hover states.
- Button feedback.
- Card interactions.
- Navigation transitions.
- Loading animations.
- Feedback after user actions.
- Animated status changes.

### E. Spatial motion

Where appropriate, explore orbital movement, circular paths, and subtle floating elements.

Avoid excessive continuous animation.

## GSAP

GSAP is an important candidate for the animation system.

Investigate the available GSAP skills and determine how to integrate:

- ScrollTrigger.
- Timelines.
- Stagger animations.
- Scroll-based transitions.
- Section reveals.
- Smooth entrance and exit animations.

Respect the existing frontend framework and avoid unnecessary architectural changes.

## Performance and accessibility

Animations must not compromise:

- Performance.
- Responsiveness.
- Accessibility.
- Navigation.
- Readability.
- Usability.

Respect `prefers-reduced-motion`.

Avoid excessive simultaneous animations and unnecessary JavaScript execution.

---

# 7. FIGMA-FIRST WORKFLOW — MANDATORY

This is the most important section of the mission.

I want the complete visual redesign created in FIGMA before any frontend implementation begins.

Use the available Figma MCP, integrations, design skills, and other relevant tools.

If a Figma connection is not available, investigate the available alternatives, but do not pretend to have created a Figma design.

## Phase 1 — Research and visual exploration

Study both references.

Collect visual observations, screenshots or reference captures when the available tools permit it.

Identify their design principles.

Create a design direction document explaining how both references will be combined.

## Phase 2 — Design system

Create the HORBIT design system in Figma.

Include:

- Color palette.
- Typography.
- Spacing system.
- Grid system.
- Border radius.
- Shadows.
- Visual surfaces.
- Buttons.
- Inputs.
- Cards.
- Badges.
- Navigation.
- Icons.
- Status indicators.
- Data visualization styles.
- Motion principles.

Use reusable components and variants.

Establish a consistent design language.

## Phase 3 — Full interface redesign

Design the existing application screens in Figma.

Inspect the current routes and determine the complete set of screens that need redesigning.

At minimum, evaluate:

- Login.
- Registration.
- Main dashboard.
- Companies.
- Company details.
- Activities and tasks.
- Task creation and editing.
- Calendar.
- Reports.
- PDF export flow.
- Settings.
- Profile.
- Modals.
- Dropdowns.
- Empty states.
- Loading states.
- Error states.

Do not limit the redesign to the dashboard.

Maintain consistency throughout the application.

## Phase 4 — Responsive design

Design the experience for:

- Desktop.
- Tablet.
- Mobile.

The mobile interface must be thoughtfully adapted, not merely a compressed desktop layout.

## Phase 5 — Motion specification

Document how important interactions should behave.

Where possible, use Figma prototypes to demonstrate:

- Page transitions.
- Card interactions.
- Scroll experiences.
- Navigation.
- Modal transitions.
- Animated components.

Figma does not need to reproduce the final production animation engine, but the intended motion must be clearly documented.

## Phase 6 — Design presentation and approval

Once the Figma proposal is complete:

Prepare a presentation containing:

1. The creative direction.
2. The visual identity.
3. The design system.
4. The redesigned screens.
5. Responsive layouts.
6. Important interactions.
7. Motion specifications.
8. A comparison between the existing interface and the proposed redesign.

Provide the actual Figma file or link when supported by the integration.

Clearly explain the major design decisions.

**STOP HERE.**

Do not modify the frontend implementation.

Do not replace existing components.

Do not introduce the new design system into the codebase.

Do not start GSAP implementation.

Wait for my explicit approval before proceeding.

---

# 8. SECOND PHASE — FRONTEND IMPLEMENTATION AFTER APPROVAL

This phase is conditional.

It can only begin after I explicitly approve the Figma proposal.

Once approved:

1. Reinspect the existing frontend.
2. Map the Figma components to the existing architecture.
3. Create an implementation plan.
4. Identify reusable existing components.
5. Implement the new design system.
6. Implement the redesigned screens.
7. Implement responsive behavior.
8. Implement the motion system.
9. Integrate GSAP where appropriate.
10. Test all interactions.
11. Validate the final implementation against Figma.

## Important implementation constraints

- Preserve all existing business logic.
- Preserve backend integrations.
- Preserve authentication.
- Preserve API contracts unless a necessary change is justified.
- Preserve database behavior.
- Preserve existing functionality.
- Do not replace functional components with static mockups.
- Do not use fake data to simulate real application behavior.
- Do not break existing routes.
- Do not remove existing functionality simply because it is not included in a visual reference.

The redesign must be an evolution of the existing HORBIT product, not a separate demonstration website.

---

# 9. QUALITY ASSURANCE

Use independent validation.

Review the final implementation for:

- Visual consistency with Figma.
- Typography.
- Spacing.
- Responsive behavior.
- Animation quality.
- Performance.
- Accessibility.
- Functional regressions.
- Browser console errors.
- Layout overflow.
- Interaction problems.

Test actual application flows.

Verify that every redesigned screen continues to work with real data.

Run the existing automated test suite and add tests where necessary.

Use browser automation or available visual testing tools when possible.

Do not claim that a screen is validated if you have not actually tested it.

---

# 10. AUTONOMY AND DECISION-MAKING

You are allowed to make creative decisions independently.

Do not ask me questions about:

- Color combinations.
- Typography.
- Card shapes.
- Layout decisions.
- Animation curves.
- Spacing.
- Visual hierarchy.
- Component styling.
- Ordinary implementation details.

Research, evaluate, and choose the strongest options.

Use all relevant installed design skills, Refero integrations, One Page Love MCP, Figma MCP, GSAP skills, and other available tools.

Do not invent tool capabilities or pretend to access integrations that are unavailable.

Do not waste time repeatedly inspecting the same reference.

Work methodically and maintain documentation of your decisions.

However, the Figma approval gate is mandatory.

**You must complete the design phase, present the proposal, and wait for my approval before touching the frontend code.**

---

# 11. FINAL CREATIVE OBJECTIVE

I want HORBIT to stop looking like a basic administrative dashboard.

I want it to feel like a distinctive, modern, animated SaaS product with its own visual universe.

The combination should capture:

- SLUSH's brutalist confidence, expressive design, vibrant colors, and animation.
- DIAGRAM's spatial aesthetics, beautiful cards, compositions, and visual depth.

The result should be recognizable as HORBIT.

Not a clone of SLUSH.

Not a clone of DIAGRAM.

A new visual identity inspired by both.

**Your first deliverable is a complete, high-quality Figma redesign. Your second deliverable, after my approval, will be its production-ready frontend implementation.**

BEGIN WITH THE ENVIRONMENT INSPECTION AND DESIGN RESEARCH.
