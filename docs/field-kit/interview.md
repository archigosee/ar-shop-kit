# Shop visit script (Phase 1)

Goal of each visit: learn how this shop sells, and ask for a **paid** pilot. Listen more than you talk.
A free pilot tells you nothing about demand; interest without a deposit counts as a no.

## Before the visit

- Pick one product from the shop's Telegram channel. Build its model and page (`add`), so the demo is
  **their** sofa, not a sample.
- Have the product link open on your phone, and one printed price tag with its QR code.
- Check the demo works on your phone over mobile data.

## The visit (about 20 minutes)

1. **Show, don't explain (3 min).** "This is your sofa." Open the link, tap *View in your room*, put it on the
   floor of the shop. Let the owner hold the phone. Show the measurements on the model.
2. **Ask, then stop talking (10 min).** Write the answers down in their words.
   - How does a customer decide to buy a sofa here? How many visits does it take?
   - How often do customers ask "will it fit?" or leave to "measure at home"? How many come back?
   - What happens when a delivered piece looks different from what the customer imagined?
   - Where do your customers come from: walking past, Telegram, TikTok, referrals?
   - What do you spend each month on photos, Telegram promotion, printed catalogues?
   - Has anyone offered you 3D or AR before? What happened?
   - How many products do you have that are not on the floor (made to order, in the warehouse)?
3. **Ask for the pilot (5 min).**
   "I will make 10 of your products in 3D, true to size, with links for Telegram and QR codes for your price
   tags, and give you a monthly report of how many people looked. It costs ____ Birr, half now as a deposit."
   Then wait for the answer.
4. **Write down** the answer and the reason, today, in `sellers.csv`.

## Pricing reminder (from the plan)

- Setup fee per model: at least 3 times your cost. `node tools/cli.mjs stats` computes it from your timed models
  and `pricing` in `data/site.json`.
- Monthly fee per shop: hosting, links, catalogue page, report; tiered by number of products.
- Compare your price with what the shop already spends on photos and promotion (question 5).

## Do not

- Quote foreign statistics about AR and sales. Promise what you can show: this demo, and later your pilot numbers.
- Agree to a free pilot.
- Promise clothing try-on or "every product" in 3D.
