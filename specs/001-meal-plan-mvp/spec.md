# Meal Plan & Grocery List MVP

## Problem
Households spend time every week deciding what to have for dinner, then going through each recipe by hand to write a grocery list. Recipes are scattered across websites and cookbooks. Totalling ingredients across meals (for example, 200 g butter in one recipe and 2 spsk in another) and scaling for the number of people eating is tedious and error-prone. Items get forgotten or bought twice, and because one person plans while another shops, the list falls out of step between them.

## Goals
- A household can collect recipes by importing them from a URL or a photo, without retyping ingredients.
- A household can plan dinners for a week together.
- A grocery list is generated from each week's dinners. It scales quantities to servings, combines and converts units to metric, and groups items by store aisle.
- Any household member can use the list in the store from a phone: check items off, add extra items, and skip staples the household always has.

## Constraints
- The app and all its data (database, recipe photos) run only on the owner's Windows PC. Nothing is hosted in the cloud.
- Other devices reach it only over the owner's private Tailscale network (tailnet), at home or away. It is never exposed to the public internet.
- The one outside service the app calls is Claude, through OpenRouter, for recipe import (AC-12, and the fallback in AC-11). The recipe text or photo is sent to OpenRouter, which passes it to a Claude provider (Anthropic, or Anthropic's models on a cloud platform) for that.
- The app is available only while the PC is on and online.

## Non-goals
- Public hosting, cloud databases, or exposure through Tailscale Funnel or port forwarding.
- E-mail of any kind (sign-in links, password-reset mails, invitations).
- Breakfast, lunch, snacks, or more than one meal per day.
- Typing in a recipe from scratch with no URL or photo. The review form can still be used to fix an import.
- Importing recipes in languages other than Danish. They might partly work, but this isn't guaranteed.
- A built-in recipe library, recipe discovery, or recommendations.
- Live sync. Changes made by other members appear on refresh or the next load, not within seconds.
- Native mobile apps.
- Showing grocery quantities in US customary units.
- Nutrition, calories, cost estimates, or store and price integration and online ordering.
- Pantry inventory tracking beyond a simple "always on hand" staples list.
- Membership management: leaving a household, removing members, belonging to more than one household, and roles or permissions. All members are equal.
- Converting between mass and volume (for example, grams of flour to dl).

## User stories
- As a household member, I want my own account, so that I can get back into my household from any device.
- As a household member, I want to create a household and invite others with a link or code, so that we share one plan and one list.
- As a household member, I want to import a Danish recipe by pasting its URL, so that I don't have to retype ingredients.
- As a household member, I want to import a recipe from a photo of a cookbook page or recipe card, so that offline recipes can be used too.
- As a household member, I want to review and correct an imported recipe before saving it, so that parsing mistakes don't end up on the grocery list.
- As a household member, I want to assign a recipe to each dinner of the week and set how many people are eating, so that quantities match what we need.
- As a household member, I want a grocery list for the week, with units combined and items grouped by aisle, so that shopping is quick.
- As a shopper, I want to check items off on my phone, so that I know what's already in the cart.
- As a household member, I want to add items that aren't from recipes, so that one list covers the whole shop.
- As a household member, I want to mark staples like salt and oil as always on hand, so that they don't clutter the list.

## Acceptance criteria

### Accounts, household & sharing
- AC-1: THE SYSTEM SHALL require each user to sign in with a personal local account (username and password, stored on the PC) before they can see or change any household data.
- AC-1a: WHEN a person creates an account, THE SYSTEM SHALL require a unique username, a display name, and a password of at least 8 characters, and SHALL store only a salted password hash.
- AC-1b: IF a sign-in attempt has a wrong username or password, THEN THE SYSTEM SHALL refuse it with a message that doesn't say which was wrong, and SHALL slow down repeated failed attempts.
- AC-1c: WHEN the owner runs the password-reset command on the PC for a username, THE SYSTEM SHALL set a new password for that account and end its existing sessions.
- AC-2: WHEN a signed-in user signs in on another device in the tailnet, THE SYSTEM SHALL give them access to the same household and its data.
- AC-2a: THE SYSTEM SHALL listen only on the PC itself (localhost) and be reached by other devices only through Tailscale over HTTPS.
- AC-3: WHEN a signed-in user who is not in any household creates a household, THE SYSTEM SHALL create it with that user as its first member and give them an invite link and code.
- AC-4: WHEN a signed-in user who is not in any household opens a valid invite link or enters a valid invite code, THE SYSTEM SHALL add them to that household with the same rights as every other member.
- AC-5: IF an invite link or code is invalid or has been replaced, THEN THE SYSTEM SHALL refuse to join and show an error message.
- AC-6: IF a user who already belongs to a household opens an invite link or code, THEN THE SYSTEM SHALL refuse to join and tell them they are already in a household.
- AC-7: THE SYSTEM SHALL keep an invite link and code valid, with no expiry, until a member regenerates it. WHEN a member regenerates it, THE SYSTEM SHALL invalidate the previous link and code.
- AC-8: WHILE a user is a member of a household, THE SYSTEM SHALL show them that household's recipes, meal plans, grocery lists, staples, and settings, and no other household's data.
- AC-9: WHEN a member changes shared data, THE SYSTEM SHALL show the change to other members the next time they load or refresh the page.
- AC-10: THE SYSTEM SHALL let any member change the household settings: household size (default servings, a positive whole number) and the first day of the week (default Monday).

### Recipe import
- AC-11: WHEN a member submits the URL of a Danish recipe, THE SYSTEM SHALL extract the title, number of servings, and ingredient lines (quantity, unit, item name) and present them in an editable review form.
- AC-12: WHEN a member uploads a photo of a Danish recipe, THE SYSTEM SHALL extract the title, number of servings, and ingredient lines and present them in the same editable review form.
- AC-13: THE SYSTEM SHALL recognise common Danish quantities and units when parsing, including fractions, kg, g, l, dl, ml, spsk, tsk, knivspids, stk, and fed.
- AC-14: WHEN parsing an ingredient line, THE SYSTEM SHALL separate preparation words (for example "hakket", "skåret i tern") from the item name and keep them as a note on the line.
- AC-15: WHILE the review form is open, THE SYSTEM SHALL let the member edit the title and servings, edit, add, or delete ingredient lines, and cancel without saving.
- AC-16: WHEN a member confirms the review form, THE SYSTEM SHALL save the recipe to the household with the values as edited.
- AC-17: IF the servings value is missing or not a positive number, THEN THE SYSTEM SHALL block saving and ask the member to enter servings.
- AC-18: IF an ingredient line cannot be parsed into a quantity, unit, and item, THEN THE SYSTEM SHALL keep the original text, highlight the line in the review form, and let the member correct it or save it as unparsed text.
- AC-19: IF the URL cannot be fetched, or no recipe is found at the URL or in the photo, THEN THE SYSTEM SHALL show an error message and save nothing.
- AC-20: WHEN a saved recipe is opened, THE SYSTEM SHALL let a member edit or delete it and keep the source URL or photo as a reference.

### Meal plan
- AC-21: THE SYSTEM SHALL present each week's meal plan as 7 dinner slots, one per day, starting on the household's first day of the week. Each slot is either empty or holds exactly one recipe.
- AC-22: WHEN a member assigns a recipe to a dinner slot, THE SYSTEM SHALL set that slot's servings to the household size, which the member can change for that slot.
- AC-23: WHEN a member clears a dinner slot, THE SYSTEM SHALL remove the recipe from that slot.
- AC-24: WHEN a member moves to the next or previous week, THE SYSTEM SHALL show that week's plan, which is kept separately from other weeks.
- AC-25: IF a recipe used in any planned slot is deleted, THEN THE SYSTEM SHALL warn the member first, and if they confirm, clear the affected slots.

### Grocery list generation
- AC-26: THE SYSTEM SHALL keep one grocery list per week. Lists for past weeks stay viewable.
- AC-27: WHEN a member generates a week's grocery list, THE SYSTEM SHALL include every ingredient from that week's planned dinners, each multiplied by (slot servings ÷ recipe servings).
- AC-28: WHEN combining lines, THE SYSTEM SHALL treat item names as the same item if they differ only in letter case or singular/plural form (for example "løg" and "Løg", "gulerod" and "gulerødder"). Names that differ in other words, such as "rødløg" and "løg", stay separate.
- AC-29: WHEN lines for the same item have units of the same dimension (mass, volume, or count), THE SYSTEM SHALL convert them to a common unit and sum them into one line.
- AC-30: WHEN lines for the same item have units of different dimensions (for example g and dl), THE SYSTEM SHALL show one line per dimension and not convert between them.
- AC-31: THE SYSTEM SHALL show all mass and volume quantities on the grocery list in metric units (g/kg, ml/dl/l). It shall convert any non-metric units in a recipe and choose a readable unit (for example 1.5 kg rather than 1500 g).
- AC-32: THE SYSTEM SHALL round each scaled grocery quantity up. Count items round up to the next whole number (1.3 eggs → 2). Mass and volume round up to a friendly step: 5 g or 5 ml below 100, 25 g or 25 ml from 100 up to 1000, and 0.1 kg or 0.1 l from 1000.
- AC-33: THE SYSTEM SHALL group grocery list items by store aisle category (Frugt & grønt, Mejeri, Kød & fisk, Brød, Kolonial, Frost, Andet).
- AC-34: WHEN a member changes an item's aisle category, THE SYSTEM SHALL use that category for the item in all future lists for the household.
- AC-35: IF an ingredient was saved as unparsed text, THEN THE SYSTEM SHALL list it verbatim, without combining it with other lines, under "Andet".
- AC-36: WHEN the week's plan changes after its list was generated, THE SYSTEM SHALL show that the list is out of date and let the member regenerate it. Regenerating keeps manual items, and keeps the checked state of items that are still on the list.

### Using the grocery list
- AC-37: WHEN a member checks or unchecks an item, THE SYSTEM SHALL save that state for the household.
- AC-38: WHEN a member adds a manual item (name, optional quantity and unit), THE SYSTEM SHALL add it to that week's list under its aisle category as its own line, never merged with lines generated from recipes.
- AC-39: WHEN a member deletes an item from the list, THE SYSTEM SHALL remove it from that week's list.
- AC-40: WHILE an item is on the household's staples list, THE SYSTEM SHALL leave it out of generated lists and show it in a collapsed "Haves altid (staples)" section that members can expand and add back to the list.
- AC-41: WHEN a member marks a list item as a staple, or removes an item from the staples list, THE SYSTEM SHALL update the staples list and apply it the next time a list is generated.

### Platform
- AC-42: THE SYSTEM SHALL be fully usable in a current mobile browser on a phone-sized screen (360 px wide and up) without horizontal scrolling, and in desktop browsers.
- AC-43: THE SYSTEM SHALL show all interface text in Danish.

### Quantities & week changes
- AC-44: WHEN an ingredient quantity is a range (for example "2–3 fed"), THE SYSTEM SHALL use the upper bound for scaling and summing.
- AC-45: WHEN a member changes the first day of the week, THE SYSTEM SHALL keep every planned dinner on its calendar date and only regroup the dates into weeks. Grocery lists that were already generated keep their original date range and stay viewable.

### Added after the UI prototype
- AC-46: THE SYSTEM SHALL list the household's members (display name and username) in the settings, read-only.
- AC-47: WHEN a member opens a generated grocery item, THE SYSTEM SHALL show which planned recipes it comes from.
- AC-48: THE SYSTEM SHALL show count units in the correct Danish singular or plural form for the quantity (for example "1 dåse", "3 dåser").

## Edge cases
- The PC is off, asleep, or offline, or a phone isn't connected to Tailscale. The app is then unreachable, and the browser shows a connection error.
- A member forgets their password. The owner resets it on the PC (AC-1c).
- Ingredients with no quantity ("salt efter smag", "peber") are listed with no quantity and are often staples.
- Range quantities ("2–3 fed hvidløg") use the upper bound (AC-44).
- A recipe with sub-sections ("Til saucen:"), or a section heading parsed as an ingredient.
- The URL is behind a paywall or login, is not a recipe page, or contains several recipes.
- The photo is blurry, rotated, handwritten, or shows only part of a page.
- A recipe uses US units (cups, oz). These are converted to metric (AC-31).
- Count units of different kinds ("3 fed hvidløg" and "1 hvidløg") are not converted into each other, so they appear as separate lines.
- Danish plurals are irregular ("gulerod"/"gulerødder", "æg"/"æg").
- The same recipe is planned on several nights. Its quantities are added together.
- Every slot in the week is empty, so the list is empty except for manual items.
- Someone changes the household size after slots are filled. Existing slots keep their servings, and only new assignments use the new default.
- Someone changes the first day of the week after plans exist. Dinners stay on their dates (AC-45).
- Two members edit the same slot or list item at the same time and the last write wins. With no live sync, one member's view can be out of date.
- A manual item matches a recipe item ("mælk" added by hand, and mælk in a recipe). They appear as two lines (AC-38).

## Open questions
None. Answers to the last round:
- The interface is Danish only (AC-43).
- Range quantities use the upper bound (AC-44).
- Changing the first day of the week keeps dinners on their calendar dates (AC-45).
