/**
 * Hybrid Academy curriculum.
 *
 * Every lesson pairs a practical MarketSpase lesson with a public YouTube
 * video that teaches the underlying skill. Videos are supplemental: the body,
 * takeaways and quiz carry the platform-specific policy and money rules.
 *
 * Course milestones are preserved for the four rank courses:
 *   ipo, qsg, smo, leadership
 */

const video = (id, title, channel, durationSec) => ({ id, title, channel, durationSec });

export const ACADEMY_COURSES = [
  // ---------------------------------------------------------------------------
  // 1. Core: platform orientation
  // ---------------------------------------------------------------------------
  {
    key: 'platform-orientation',
    legacyTitle: 'Initial Planning Orientation (IPO)',
    title: 'Platform Orientation & Business Model',
    tagline: 'How the marketplace, storefronts, drop-shipping and commissions fit together.',
    description: `This is the first step in the MarketSpase Academy. Learn how the hybrid business actually works: a product marketplace, partner storefronts, approved supplier drop-shipping and network commissions tied to product activity. Then learn where money comes from, how a store order becomes a payout, what KYC and activation unlock, and how to plan your first 30 days. Complete all five lessons and pass each quiz. Your orientation milestone is recorded automatically.`,
    milestone: 'ipo',
    sortOrder: 0,
    lessons: [
      {
        title: 'Start here: how MarketSpase works',
        summary: 'The four participants, the three earning paths and the one rule that keeps everything honest: products first.',
        video: video('URZ8VlgBrwE', 'What Is Dropshipping? How does It Work? Easy Dropshipping for Beginners Guide', 'Shopify Success', 214),
        body: `MarketSpase is not a single-channel business. It combines a product marketplace, partner storefronts, approved supplier drop-shipping and a network commission model tied to product activity. The platform is the marketplace and the payment layer. Partners are the resellers and storefront owners. Suppliers are partners who list products they can fulfil. Customers buy from a partner's storefront or from the marketplace.

A normal order has four participants. The customer pays for a product. The reseller owns the storefront and earns the reseller margin. The supplier, when the product is partner-supplied, ships directly to the customer and earns the supplier net price. MarketSpase handles checkout, order records, fees and escrow. Not every product is drop-shipped: MarketSpase-owned products and resale stock follow their own fulfilment paths. Drop-shipping applies to approved partner-supplied products, not the entire business.

Your first decision is which path you want to use. You can sell approved products from your storefront, supply products you can fulfil, build a team that sells, or combine all three. Most members start with one product and one simple storefront, then add a team once the selling habit is real.

Two gates matter. KYC (identity verification) gates commerce and cash-out. Activation gates withdrawals and outgoing wallet transfers. You can explore, learn, sell and earn before activation. You cannot withdraw or send outgoing transfers until you are activated.

Before you move on, open Products in the dashboard and look at the three paths: Browse marketplace, Find products to resell, and Products I supply. You do not need to list anything yet. You only need to know where each path lives.`,
        takeaways: [
          'MarketSpase combines a marketplace, partner storefronts, supplier drop-shipping and product-backed commissions.',
          'Drop-shipping applies to approved partner-supplied products, not every product on the platform.',
          'A store order involves a customer, a reseller, a supplier and the platform payment layer.',
          'KYC gates commerce and cash-out; activation gates withdrawals and outgoing transfers.',
          'Start with one product and one storefront before adding a team.',
        ],
        transcript: `Video summary (not verbatim) - The Shopify Success video explains the basic drop-shipping chain: a customer orders from a store, the seller passes the order to a supplier, and the supplier ships directly to the customer. The lesson maps that chain onto MarketSpase: partner storefront, approved supplier, platform checkout and escrow. It also explains why drop-shipping is one fulfilment path inside a wider marketplace, not the whole business model.`,
        quiz: [
          {
            q: 'What does MarketSpase combine?',
            options: [
              'Only recruitment fees and rank levels',
              'A marketplace, partner storefronts, supplier drop-shipping and product-backed commissions',
              'A single supplier and a single store',
            ],
            answer: 1,
          },
          {
            q: 'Which statement about drop-shipping is true?',
            options: [
              'Every product on MarketSpase is drop-shipped',
              'It applies to approved partner-supplied products, while other products use other fulfilment paths',
              'It means the reseller must hold all the stock',
            ],
            answer: 1,
          },
          {
            q: 'What does KYC unlock?',
            options: ['Commerce access and cash-out eligibility', 'Free products', 'A higher rank automatically'],
            answer: 0,
          },
          {
            q: 'What does activation unlock?',
            options: ['Withdrawals and outgoing wallet transfers', 'The ability to browse products', 'The ability to create an account'],
            answer: 0,
          },
        ],
      },
      {
        title: 'The three ways you earn',
        summary: 'Retail margin, supplier income and network commissions — what each one pays, and what it does not pay.',
        video: video('vj3ZNilgmGw', 'Marketplace Business Models', 'The Business Engineer', 364),
        body: `MarketSpase has three earning paths, and they are not interchangeable.

Retail margin is the difference between the customer price and your cost after platform fees and delivery. You can earn it by reselling an approved product from your storefront. Store sales pay the reseller margin only. They do not pay upline or team commission.

Supplier income is for partners who list products they can fulfil. You set the supplier net price you must receive. MarketSpase adds its margin and the reseller's margin. When the customer buys, the supplier amount is held in escrow and released after the buyer-protection window, currently seven days after fulfilment. Your payout is the supplier net amount, not the full retail price.

Network commissions are tied to product activity in your team, according to the compensation plan. They are not paid for signing people up, for training alone or for recruitment fees. Store sales do not create upline commission. Wholesale and resale stock purchases are trade capital and are non-commissionable by default. Personal purchases remain commissionable where the plan allows.

The practical rule is simple: if no product is sold or supplied, there is no earning event. Your job is to choose the path that fits your resources. If you have no stock, start with resale and supplier products. If you can source and ship, list a supplier product. If you can coach, build a team that sells real products.`,
        takeaways: [
          'Retail margin comes from selling a product through your storefront.',
          'Supplier income is your net price, released after the escrow window.',
          'Network commissions follow product activity, not recruitment fees.',
          'Store sales pay reseller margin only, with no upline commission.',
          'Wholesale and resale stock purchases are non-commissionable by default.',
        ],
        transcript: `Video summary (not verbatim) - The Business Engineer compares marketplace models: take-rate, subscription, listing fees and value-added services. The lesson adapts that thinking to MarketSpase: retail margin on a resale, supplier net income on a supplied product, and network commissions tied to product activity. It also explains the boundaries: no recruitment-only pay, no upline commission on store sales and no commission on wholesale stock by default.`,
        quiz: [
          {
            q: 'What does a store sale pay the reseller?',
            options: ['The reseller margin only', 'A team commission plus a bonus', 'A fixed salary'],
            answer: 0,
          },
          {
            q: 'When is supplier income released?',
            options: ['Immediately at checkout', 'After the buyer-protection escrow window', 'Only after the supplier recruits a partner'],
            answer: 1,
          },
          {
            q: 'What creates a network commission?',
            options: ['Signing up', 'Product activity in the team', 'Completing a training course'],
            answer: 1,
          },
          {
            q: 'How are wholesale and resale stock purchases treated?',
            options: ['Always commissionable', 'Non-commissionable by default', 'Paid as a recruitment bonus'],
            answer: 1,
          },
        ],
      },
      {
        title: 'How a store order becomes money',
        summary: 'Checkout, fees, escrow, delivery and release — the full lifecycle of a real order.',
        video: video('q7ypegQliMk', 'How Does Escrow.com Work?', 'Escrow_com', 88),
        body: `A store order is a chain of events, not a single payment. The customer checks out and pays. MarketSpase creates the order, records the amounts and reserves supplier stock where stock is tracked. The supplier or store fulfils the order. The customer receives it. The return window runs. Only then is the seller or supplier payout released from escrow.

The order records several amounts: the total the customer paid, the platform margin, the supplier amount and the reseller margin. New store orders use a platform fee policy, which means MarketSpase absorbs the actual Paystack fee variance so the quoted reseller margin is protected. Delivery is charged according to the order and may be split by supplier group.

Escrow is the protection layer. For partner-supplied products, the supplier payout is held for the product escrow window, currently seven days after fulfilment. For store orders, the seller payout is held until delivery plus the return window. If the order is refunded, cancelled or reversed, the escrow release is reversed and the ledger records the correction. Pending, released and paid are different states. Your wallet ledger is the source of truth.

Review your orders and ledger weekly. Know what is pending, what has been released and what is still inside a return window. If an amount looks wrong, collect the order reference and ask support instead of guessing. Never promise a customer a payout date that the escrow rules do not support.`,
        takeaways: [
          'An order moves through checkout, fulfilment, delivery, return window and escrow release.',
          'New store orders use a platform fee policy that protects the quoted reseller margin.',
          'Supplier payouts are held for the product escrow window, currently seven days after fulfilment.',
          'Refunds and reversals correct the ledger; pending and released money are not the same.',
          'The wallet ledger is the source of truth for what you actually earned.',
        ],
        transcript: `Video summary (not verbatim) - Escrow.com explains how a neutral third party holds funds until both sides meet the agreed conditions. The lesson maps that to MarketSpase: checkout creates the order, the platform records the margin and supplier amounts, delivery and the return window must complete, and only then does escrow release. It also covers refunds, reversals and why the ledger, not a screenshot, is the source of truth.`,
        quiz: [
          {
            q: 'What happens before escrow releases a store payout?',
            options: ['Nothing, it releases at checkout', 'Fulfilment, delivery and the return window', 'The reseller must recruit one person'],
            answer: 1,
          },
          {
            q: 'What does the platform fee policy on new store orders protect?',
            options: ['The quoted reseller margin', 'The supplier recruitment bonus', 'The customer delivery fee'],
            answer: 0,
          },
          {
            q: 'How long is the partner-product supplier escrow window in this lesson?',
            options: ['Seven days after fulfilment', 'One hour after checkout', 'Ninety days after listing'],
            answer: 0,
          },
          {
            q: 'Where should you confirm what you actually earned?',
            options: ['The wallet ledger', 'A social media comment', 'A screenshot from another partner'],
            answer: 0,
          },
        ],
      },
      {
        title: 'KYC, activation and compliance',
        summary: 'What identity verification unlocks, what activation gates, and the claims you must never make.',
        video: video('vLeC6khWzpM', 'What is Know Your Customer (KYC)', 'Axis Bank', 158),
        body: `KYC means Know Your Customer. It is the identity check that lets a financial platform confirm who you are before it moves money or opens commerce features. MarketSpase requires KYC for commerce and cash-out. You will be asked for a government-issued ID, a matching name and usually a selfie or liveness check. The name on your bank account and payout account must match your verified identity.

KYC is not the same as activation. Activation is the paid partner step that unlocks withdrawals and outgoing wallet transfers. A KYC-verified member can use the platform, sell, resell, own a storefront, supply products, fund campaigns and earn before activation. Activation changes the account to partner status and opens cash-out. If an activation order is refunded, activation is reversed and cash-out locks again.

Compliance is part of the same system. Never guarantee income. Never say a product will cure a medical condition unless the approved label supports it. Never use fake urgency, fake testimonials or "last chance" pressure. Only contact people who have opted in or have a legitimate reason to hear from you. Disclose paid partnerships and affiliate links where required. Keep records of orders, claims and customer consent.

Your identity and your reputation are business assets. A clean KYC record, honest product claims and respectful follow-up protect both. If a customer asks for a claim you cannot support, say you will check and come back with the approved information. That is professionalism, not weakness.`,
        takeaways: [
          'KYC verifies identity and is required for commerce and cash-out.',
          'Activation is separate: it unlocks withdrawals and outgoing transfers.',
          'Members can sell, resell and earn before activation, but cannot cash out.',
          'Never guarantee income or make unsupported product claims.',
          'Contact people who opted in, disclose paid links and keep records.',
        ],
        transcript: `Video summary (not verbatim) - Axis Bank explains KYC as the process of verifying a customer's identity, address and risk profile before providing financial services. The lesson connects that to MarketSpase: identity verification unlocks commerce, a matching payout account protects withdrawals, and activation is a separate cash-out gate. It closes with the compliance standards every partner must follow: no income guarantees, no unsupported claims and no spam.`,
        quiz: [
          {
            q: 'What does KYC verify?',
            options: ['Your identity', 'Your recruitment rank', 'Your social media followers'],
            answer: 0,
          },
          {
            q: 'What is the difference between KYC and activation?',
            options: [
              'KYC gates commerce; activation gates withdrawals and outgoing transfers',
              'They are the same thing',
              'Activation gates commerce; KYC gates withdrawals',
            ],
            answer: 0,
          },
          {
            q: 'Which claim is acceptable?',
            options: ['Guaranteed income in 30 days', 'An approved product benefit supported by the label', 'A cure for a disease without evidence'],
            answer: 1,
          },
          {
            q: 'What should you do before contacting someone about a product?',
            options: ['Make sure there is consent or a legitimate reason, and keep it respectful', 'Add them to every group you can find', 'Promise them a guaranteed profit'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Your first 30 days: launch, sell, review',
        summary: 'A product-first plan for week one to week four, with the numbers to review at the end.',
        video: video('YImqGsOPqU8', 'How to Actually Start Shopify Dropshipping (FOR BEGINNERS)', 'Ac Hampton', 1112),
        body: `Your first 30 days are not a launch party. They are a test of whether you can choose a product, explain it clearly, start conversations and follow up. The goal is one real sale and one repeatable habit, not a perfect storefront.

Week one is setup. Complete KYC. Finish your profile. Choose three approved products you can explain and afford to fulfil. Build your storefront with clear photos, a simple description, the price, delivery expectations and a returns line. Learn one product fact, one customer problem and one proof point for each product.

Week two is conversations. Share your storefront link with people who have a reason to care. Talk to ten people, not a thousand. Ask what they use now, what they like and what frustrates them. Log every conversation and the next follow-up date. Do not pitch before you understand the problem.

Week three is follow-up and fulfilment. Send the information you promised. Answer objections with facts. Process the first order carefully, confirm delivery and ask for a review. Week four is review. Count conversations, store visits, orders, conversion and repeat interest. Keep the product and message that worked. Drop the one that produced nothing. Plan the next month with one product, one channel and one follow-up habit.

Do not buy stock you cannot sell. Do not promise income. Do not compare yourself to someone else's highlight reel. A modest first month with real customers is a better foundation than a loud launch with refunds.`,
        takeaways: [
          'Week one: KYC, profile, three products and a simple storefront.',
          'Week two: ten real conversations, not mass messaging.',
          'Week three: follow up, fulfil carefully and ask for a review.',
          'Week four: review conversations, visits, orders, conversion and repeat interest.',
          'Do not buy stock you cannot sell or promise income.',
        ],
        transcript: `Video summary (not verbatim) - Ac Hampton walks through a practical first store setup: choose a product, build a simple store, prepare product content and start with a small test rather than a large inventory bet. The lesson turns that into a 30-day MarketSpase plan: KYC and storefront setup, ten real conversations, careful fulfilment, review requests and a weekly numbers review.`,
        quiz: [
          {
            q: 'What is the main goal of the first 30 days?',
            options: ['One real sale and a repeatable habit', 'A perfect storefront', 'Recruiting ten partners'],
            answer: 0,
          },
          {
            q: 'How many conversations should week two focus on?',
            options: ['Ten real conversations', 'Everyone in your contact list at once', 'A thousand cold DMs'],
            answer: 0,
          },
          {
            q: 'What should you do before pitching a product?',
            options: ['Understand the customer problem', 'Offer a discount', 'Ask them to join your team'],
            answer: 0,
          },
          {
            q: 'What should you review at the end of the month?',
            options: ['Conversations, visits, orders, conversion and repeat interest', 'Only follower count', 'Only how many people you recruited'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 2. Core: product selling
  // ---------------------------------------------------------------------------
  {
    key: 'product-selling',
    legacyTitle: 'Quick Start Guide (QSG)',
    title: 'Product Selling Essentials',
    tagline: 'From product knowledge to discovery, objections, closing and repeat customers.',
    description: `Selling is a skill, not a personality trait. This course teaches the full retail conversation: know the product and the customer, ask discovery questions before pitching, present value instead of features, handle price, timing and trust objections, close with a clear next step, and follow up so one sale becomes repeat business. Complete all six lessons and pass each quiz. Your selling milestone is recorded automatically.`,
    milestone: 'qsg',
    sortOrder: 1,
    lessons: [
      {
        title: 'Know your product and your customer',
        summary: 'Build a one-page product sheet and match it to a real customer problem.',
        video: video('v6EWN4EjHM0', 'How To Create a Buyer Persona (FREE Template)', 'HubSpot Marketing', 352),
        body: `You cannot sell what you cannot explain. Before you share a product, write a one-page product sheet: what it does, who it is for, the problem it solves, the price, delivery time, return rules and one proof point. If you cannot fill the sheet, you are not ready to sell it.

Then build a customer profile. Who has this problem? What are they using now? What does the problem cost them in money, time or frustration? What would a good outcome look like? What would make them hesitate? The answers tell you which benefit to lead with and which objection to expect.

Product knowledge is not a list of features. A feature is what the product has. A benefit is what the customer gets. An outcome is what changes in the customer's life or business. "USB-C charging" is a feature. "One cable for your phone and laptop" is a benefit. "You stop carrying three chargers" is an outcome.

Practise a 60-second explanation out loud. Start with the customer's problem, then the product, then the proof, then the next step. If you stumble, simplify. The best sellers make the complex feel obvious, not impressive.

Choose three products you can honestly recommend. Do not choose ten. Depth beats variety when you are learning.`,
        takeaways: [
          'Write a one-page product sheet before you sell.',
          'Know the customer, their current alternative and the cost of the problem.',
          'Translate features into benefits and outcomes.',
          'Practise a 60-second explanation out loud.',
          'Start with three products you can honestly recommend.',
        ],
        transcript: `Video summary (not verbatim) - Alex Hormozi explains that selling is about understanding the buyer's problem and framing the offer around the outcome they want, not pushing features. The lesson turns that into a product sheet and customer profile, then teaches a simple 60-second explanation: problem, product, proof, next step.`,
        quiz: [
          {
            q: 'What belongs on a one-page product sheet?',
            options: ['Only the price', 'What it does, who it is for, the problem, price, delivery, returns and proof', 'Only the supplier name'],
            answer: 1,
          },
          {
            q: 'What is a benefit?',
            options: ['A feature of the product', 'What the customer gets because of the feature', 'The supplier net price'],
            answer: 1,
          },
          {
            q: 'How many products should a beginner start with?',
            options: ['Three they can honestly recommend', 'Fifty to look busy', 'Every product in the marketplace'],
            answer: 0,
          },
          {
            q: 'What is the right order for a 60-second explanation?',
            options: ['Problem, product, proof, next step', 'Price, pressure, close', 'Feature, feature, feature'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Discovery: ask before you pitch',
        summary: 'Five questions that uncover the real problem, the impact and the next step.',
        video: video('TUPOjb12xe0', '9 Powerful Sales Discovery Questions (And 12 Essential Follow-ups)', 'Salesman.com', 991),
        body: `Discovery is the part of the conversation where you stop guessing. Your goal is to understand the customer's situation, the problem, the impact, the outcome they want and who else is involved. You are not interrogating them. You are earning the right to recommend something.

Open with permission: "Can I ask a few questions so I don't recommend the wrong thing?" Then ask open questions and listen. Good discovery sounds like: What are you using now? What works about it? What is not working? What happens if nothing changes? What would a good outcome look like? Who else is involved in the decision? What is your timeline?

Listen for the customer's words. If they say "I'm tired of wasting money on products that don't last," use that phrase later. Do not translate it into marketing language. Their words are more persuasive than yours.

Take notes and summarise back: "So the real issue is X, it costs you Y, and you want Z by [date]. Did I get that right?" This does two things. It confirms you understood, and it lets the customer correct you before you present.

Qualify gently. Need, budget, timing and fit matter. If the customer has no need or no budget, do not force a sale. Offer a smaller option, a later follow-up or a referral. A clean no is better than a refund.`,
        takeaways: [
          'Ask permission before asking discovery questions.',
          'Understand the situation, problem, impact, desired outcome and decision process.',
          "Listen for the customer's exact words and reuse them.",
          'Summarise back so the customer can correct you.',
          'Qualify for need, budget, timing and fit; do not force a sale.',
        ],
        transcript: `Video summary (not verbatim) - Salesman.com walks through nine discovery questions and follow-ups that uncover a buyer's situation, problem and motivation. The lesson adapts them to a product conversation: ask permission, listen more than you pitch, summarise the problem in the customer's words, and qualify before presenting a solution.`,
        quiz: [
          {
            q: 'What is the purpose of discovery?',
            options: ['To understand the customer before recommending', 'To pitch every feature quickly', 'To pressure the customer into a yes'],
            answer: 0,
          },
          {
            q: 'Which is a good discovery question?',
            options: ["What happens if nothing changes?", "Why haven't you bought yet?", 'Do you want the most expensive option?'],
            answer: 0,
          },
          {
            q: 'Why should you summarise the problem back?',
            options: ['To confirm understanding and let the customer correct you', 'To fill silence', 'To show off your vocabulary'],
            answer: 0,
          },
          {
            q: 'What should you do if there is no need or no budget?',
            options: ['Offer a smaller option, a later follow-up or a referral', 'Pressure them anyway', 'Argue about their budget'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Present value, not features',
        summary: 'Connect the product to the customer’s problem, outcome, time and risk.',
        video: video('eu8dN4n_eV8', 'How to Sell Value vs. Price', 'Brian Tracy', 290),
        body: `A presentation is not a product tour. It is a short argument that the product is worth more than the money, time and risk it costs the customer. Lead with the problem the customer already told you. Then show the outcome, the proof and the reason to act now.

Use a simple value frame. Dream outcome: what changes for the customer? Likelihood: why will it work for them? Time: how fast will they see it? Effort: how much work do they have to do? The stronger those four answers, the less price matters.

Features support the argument, but they are not the argument. "This bag has a 20-litre capacity" is a feature. "You can carry a laptop, gym clothes and lunch in one bag" is a benefit. "You stop carrying two bags on your commute" is the outcome. Say the outcome first, then the feature that makes it credible.

Use proof that matches the claim. A customer review for durability, a photo for fit, a demonstration for ease of use. Do not use a generic testimonial for a specific claim. If you do not have proof, say what you know and offer a small first step.

Price comes last. Present the total, what is included, delivery and the return rule. Do not discount before the customer objects. If they hesitate, ask what part is uncertain. A discount is a tool, not a reflex.`,
        takeaways: [
          'Lead with the customer’s problem, not the product tour.',
          'Use the value frame: outcome, likelihood, time and effort.',
          'Say the outcome first, then the feature that supports it.',
          'Match proof to the specific claim.',
          'Present price after value and do not discount reflexively.',
        ],
        transcript: `Video summary (not verbatim) - Brian Tracy explains the difference between selling on price and selling on value: understand what the buyer is really trying to achieve, then connect the offer to that outcome. The lesson applies it with a simple value frame and shows how to use proof, present price last and avoid reflexive discounting.`,
        quiz: [
          {
            q: 'What should a presentation lead with?',
            options: ['The customer’s problem and desired outcome', 'A list of every feature', 'The cheapest price'],
            answer: 0,
          },
          {
            q: 'Which is an outcome?',
            options: ['The bag has 20 litres of space', 'You stop carrying two bags on your commute', 'The bag is made of nylon'],
            answer: 1,
          },
          {
            q: 'When should you present the price?',
            options: ['After the value is clear', 'Before asking any questions', 'Only if the customer begs'],
            answer: 0,
          },
          {
            q: 'What should you do when a customer hesitates?',
            options: ['Ask what part is uncertain', 'Immediately discount', 'Pressure them with a countdown'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Objections: price, timing and trust',
        summary: 'A four-step response that turns an objection into a useful conversation.',
        video: video('mDWUpuumAuo', '9 Minute Training To Destroy Any Sales Objection', 'Jeremy Miner', 540),
        body: `An objection is not a rejection. It is usually a request for more information, a risk the customer cannot yet see past, or a timing problem. Your job is to understand which one before you respond.

Use four steps. Acknowledge: "That's a fair concern." Clarify: "When you say it's expensive, is it the total price or the payment timing?" Respond with the specific fact, proof or option. Confirm: "Does that answer it, or is there another part?" This prevents you from answering the wrong objection.

Price objections are usually value or cash-flow objections. Compare the price to the cost of the problem, show what is included, offer a smaller package or a payment option if available, and never pretend the price is lower than it is. If the customer truly cannot afford it, say so and offer a later follow-up.

Timing objections often hide a priority problem. Ask what needs to happen before they can move. If the answer is vague, agree on a specific follow-up date. If the answer is real, respect it.

Trust objections need proof and transparency. Show reviews, explain delivery and returns, use a small first step, and be honest about what the product cannot do. Trust is built by what you disclose, not by what you exaggerate. Never argue, pressure or invent scarcity.`,
        takeaways: [
          'An objection is information, not a rejection.',
          'Acknowledge, clarify, respond and confirm.',
          'Price objections are usually about value or cash flow.',
          'Timing objections often hide a priority problem.',
          'Build trust with proof, transparency and a small first step.',
        ],
        transcript: `Video summary (not verbatim) - Jeremy Miner shows how to stay calm and curious when a buyer raises an objection, instead of immediately defending or discounting. The lesson turns that into a four-step response for MarketSpase: acknowledge, clarify, respond with the right fact or option, and confirm the concern is resolved. It covers price, timing and trust objections.`,
        quiz: [
          {
            q: 'What is an objection usually?',
            options: ['A request for information or an unresolved risk', 'A personal attack', 'A guaranteed no'],
            answer: 0,
          },
          {
            q: 'What is the correct four-step response?',
            options: ['Acknowledge, clarify, respond, confirm', 'Argue, discount, pressure, close', 'Ignore, repeat, escalate, leave'],
            answer: 0,
          },
          {
            q: 'What is a price objection often really about?',
            options: ['Value or cash flow', 'The customer’s dislike of your logo', 'Your follower count'],
            answer: 0,
          },
          {
            q: 'How do you build trust?',
            options: ['Proof, transparency and a small first step', 'Fake urgency', 'Exaggerating what the product can do'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Close with a clear next step',
        summary: 'Summarise, ask directly, confirm the order and set delivery expectations.',
        video: video('xaY-YpePuio', 'Closing the Sale: 9 Common Objections', 'Brian Tracy', 390),
        body: `Closing is not a trick. It is the moment you and the customer agree on the next step. If discovery and value were done well, the close should feel like a conclusion, not a confrontation.

First, summarise: "You wanted [outcome], the [product] solves [problem], it costs [price], delivery is [time], and returns are [rule]. Is that right?" Then ask directly: "Would you like me to process the order?" Or offer two good options: "Would you prefer the single pack or the two-pack?" Do not ask a question that invites a vague maybe.

If the customer hesitates, go back to the unresolved risk. Is it price, delivery, trust, fit or timing? Answer that specific issue, then ask again. If they still say no, accept it respectfully. Ask whether you can follow up in a month. A clean no protects the relationship and your reputation.

After the yes, confirm the order details, payment, delivery address, expected delivery window and return rules. Send a written confirmation. Set the first follow-up date. The sale is not finished when the money arrives; it is finished when the customer receives what you promised.

Never use fake countdowns, hidden fees or pressure. A short-term close built on pressure becomes a refund, a chargeback and a lost customer.`,
        takeaways: [
          'Summarise the problem, solution, price, delivery and return rule.',
          'Ask directly or offer two good options.',
          'Handle the specific unresolved risk before asking again.',
          'Accept a no respectfully and ask for a future follow-up.',
          'After the yes, confirm the order and set delivery expectations.',
        ],
        transcript: `Video summary (not verbatim) - Brian Tracy reviews common closing objections and shows how to answer them by returning to value, proof and the customer's own priorities. The lesson adapts that to MarketSpase: summarise the agreement, ask for the order directly, isolate the real hesitation, confirm the details and set delivery expectations. It rejects fake urgency and pressure closes.`,
        quiz: [
          {
            q: 'What is a close?',
            options: ['An agreement on the next step', 'A pressure tactic', 'A discount'],
            answer: 0,
          },
          {
            q: 'What should you do before asking for the order?',
            options: ['Summarise the problem, solution, price, delivery and returns', 'Post the price on social media', 'Ask them to recruit a friend'],
            answer: 0,
          },
          {
            q: 'What should you do if the customer hesitates?',
            options: ['Find and answer the specific unresolved risk', 'Repeat the same pitch louder', 'Walk away without a word'],
            answer: 0,
          },
          {
            q: 'What should you confirm after the yes?',
            options: ['Order details, payment, address, delivery window and return rules', 'Only the customer’s social handle', 'Nothing, the sale is done'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Follow up and earn repeat customers',
        summary: 'A simple post-sale cadence that protects the relationship and creates repeat orders.',
        video: video('janQTa3ay5w', 'How to Follow Up Without Being Annoying', 'Jeremy Miner', 1434),
        body: `Most sales are not made on the first conversation. They are made in the follow-up. But follow-up is not "just checking in." Every touch should add value, keep a promise or move the customer to a clear next step.

Use a simple cadence. Day one: thank the customer and confirm the order, delivery window and return rule. Day three: check that the product arrived and answer any setup question. Day seven: ask for an honest review or a photo. Day thirty: ask whether they need a refill, a bundle or a different product. For a prospect who has not bought, agree on a specific date and send the information you promised.

Personalise every message. Reference the customer's problem, the product they bought or the conversation you had. Do not send the same broadcast to everyone. If they ask you to stop, stop and record it. Consent is not optional.

Repeat business is cheaper than new business. A customer who bought once is more likely to buy again when you solve the next problem. Ask: "What else are you trying to fix this month?" That question is more useful than another discount.

Reviews and referrals are part of follow-up. Ask after a positive experience, make it easy and never offer a fake review. A honest review is social proof; a bought review is a liability.`,
        takeaways: [
          'Every follow-up should add value or move to a next step.',
          'Use a day 1, 3, 7 and 30 post-sale cadence.',
          'Personalise messages and respect opt-outs.',
          'Ask what else the customer is trying to fix.',
          'Ask for honest reviews and referrals after a positive experience.',
        ],
        transcript: `Video summary (not verbatim) - Jeremy Miner explains how to follow up with a prospect without sounding needy or annoying: keep a reason for the contact, add value and make the next step easy. The lesson turns that into a post-sale cadence for MarketSpase: confirm delivery, check in, ask for a review, offer a reorder and keep records of consent.`,
        quiz: [
          {
            q: 'What should every follow-up do?',
            options: ['Add value or move to a clear next step', 'Repeat the same sales pitch', 'Ask for a discount'],
            answer: 0,
          },
          {
            q: 'Which cadence is recommended?',
            options: ['Day 1, 3, 7 and 30', 'Every hour forever', 'Only when you need money'],
            answer: 0,
          },
          {
            q: 'What should you do when a customer asks you to stop?',
            options: ['Stop and record it', 'Send one more message', 'Add them to another group'],
            answer: 0,
          },
          {
            q: 'When should you ask for a review?',
            options: ['After a positive experience', 'Before they receive the product', 'Only if they pay for it'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 3. Core: sales operating system
  // ---------------------------------------------------------------------------
  {
    key: 'sales-operating-system',
    legacyTitle: 'Standard Method of Operation (SMO)',
    title: 'Sales Operating System',
    tagline: 'The weekly rhythm that turns activity into orders, margin and repeat customers.',
    description: `A sales business becomes predictable when the week is designed. This course installs the operating system: a weekly scorecard, a clean pipeline with follow-up dates, store conversion basics, a social selling rhythm and honest claims. Complete all five lessons and pass each quiz. Your sales operating system milestone is recorded automatically.`,
    milestone: 'smo',
    sortOrder: 2,
    lessons: [
      {
        title: 'Your weekly sales scorecard',
        summary: 'Six numbers to track, and the difference between activity you control and results you want.',
        video: video('eTfktfHzU0w', 'KPIs Every Sales Manager Must Measure And Track (5 TOP KPIs)', 'DoerPreneur Soft', 448),
        body: `A scorecard tells you whether the week worked. It should be small enough to review in ten minutes and honest enough to change your behaviour.

Track six numbers. Conversations: how many real product or customer conversations did you have? Store visits: how many people opened your storefront or product link? Orders: how many paid orders? Revenue and margin: what did you sell and what did you keep after fees and delivery? Conversion: orders divided by visits or conversations. Repeat rate: how many customers bought again or asked about another product?

Separate leading indicators from lagging indicators. Conversations, follow-ups and store visits are leading; orders and margin are lagging. You control the leading numbers. If the lagging numbers are down, check the leading numbers first. You cannot fix a revenue number directly; you can fix the activity that produces it.

Review weekly, not daily. Daily fluctuations are noise. A weekly review answers three questions: What worked? What did not? What will I change next week? Write one action for each answer.

Do not chase vanity metrics. Followers, likes and views matter only if they lead to conversations, visits or orders. A thousand likes with no orders is entertainment. Ten conversations with two orders is a business.`,
        takeaways: [
          'Track conversations, visits, orders, revenue/margin, conversion and repeat rate.',
          'Leading indicators are activity you control; lagging indicators are results.',
          'Review weekly, not daily.',
          'Ask what worked, what did not and what changes next week.',
          'Do not optimise vanity metrics that never become conversations or orders.',
        ],
        transcript: `Video summary (not verbatim) - DoerPreneur Soft lists five sales KPIs managers should track and explains why each one matters. The lesson adapts the list for a MarketSpase partner: conversations, store visits, orders, revenue and margin, conversion and repeat rate. It separates leading activity from lagging results and gives a simple weekly review.`,
        quiz: [
          {
            q: 'Which is a leading indicator?',
            options: ['Conversations and follow-ups', 'Monthly revenue', 'Rank'],
            answer: 0,
          },
          {
            q: 'How often should you review the scorecard?',
            options: ['Weekly', 'Every hour', 'Once a year'],
            answer: 0,
          },
          {
            q: 'What should a weekly review answer?',
            options: ['What worked, what did not and what changes next week', 'Who to blame', 'How to go viral'],
            answer: 0,
          },
          {
            q: 'Which metric is usually vanity?',
            options: ['Follower count with no conversations', 'Orders', 'Repeat rate'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Pipeline and follow-up cadence',
        summary: 'Every prospect needs a stage, a next action and a date.',
        video: video('XjK7831oKEs', 'How To Create A Sales Pipeline (HubSpot Tutorial for Beginners)', 'Stewart Gauld', 945),
        body: `A pipeline is a list of real people with a next action. It is not a contact dump. If a prospect has no next action and no date, they are not in a pipeline; they are in a graveyard.

Use six stages: new, contacted, qualified, proposal, negotiation and won or lost. New means you have a name and a reason to talk. Contacted means you have reached out. Qualified means there is a real need, budget and timeline. Proposal means they have seen the product and price. Negotiation means you are resolving a specific objection. Won or lost means the conversation has a conclusion.

Every update needs a note and a next action date. "Send the two-pack price on Tuesday" is a next action. "Follow up later" is not. Review the pipeline every Monday. Move stale deals to lost or schedule a real follow-up. A clean pipeline is more valuable than a big one.

Use a follow-up cadence of two or three touches over seven to ten days, then a longer check-in. Mix channels when appropriate: a message, a call, a voice note, an email. Do not send the same message five times. Each touch should add a fact, an answer or a useful next step.

Forecast simply: pipeline value multiplied by your honest probability. Do not inflate the number to feel busy. The forecast is a planning tool, not a motivational poster.`,
        takeaways: [
          'A pipeline is real people with a next action and a date.',
          'Use stages from new to won or lost.',
          'Review the pipeline weekly and clean stale deals.',
          'Use two or three value-adding touches over seven to ten days.',
          'Forecast with honest probabilities, not wishful numbers.',
        ],
        transcript: `Video summary (not verbatim) - Stewart Gauld shows how to build a sales pipeline with clear stages and use it to track deals. The lesson adapts the stages for MarketSpase product conversations: new, contacted, qualified, proposal, negotiation and won or lost. It adds the discipline that makes a pipeline useful: a note, a next action and a date for every prospect.`,
        quiz: [
          {
            q: 'What makes a prospect part of a real pipeline?',
            options: ['A next action and a date', 'A profile photo', 'A large follower count'],
            answer: 0,
          },
          {
            q: 'Which stage comes after qualified?',
            options: ['Proposal', 'New', 'Lost'],
            answer: 0,
          },
          {
            q: 'How often should you review the pipeline?',
            options: ['Weekly', 'Once a quarter', 'Never'],
            answer: 0,
          },
          {
            q: 'What should a follow-up touch do?',
            options: ['Add a fact, an answer or a useful next step', 'Repeat the same message', 'Pressure the customer'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Store conversion: traffic to orders',
        summary: 'The product page, price, proof, delivery and checkout levers that turn visits into sales.',
        video: video('2Azr4Cihay4', 'I Studied 1,000 Shopify Stores, Here’s What Works in 2026', 'Arsh Sanwarwala', 905),
        body: `Traffic is not the same as sales. Conversion is the percentage of visitors who order. If you have traffic but no orders, the problem is usually clarity, trust or friction.

Start with the product page. The first screen should say what the product is, who it is for, the price, the delivery expectation and the main benefit. Use clear photos from more than one angle. Show the size, colour or quantity options. Put the return rule and delivery time near the buy button, not buried at the bottom.

Price is a conversion lever, but not the only one. A clear price with what is included feels safer than a cheap price with hidden delivery. If delivery is extra, say so early. If there is a bundle, explain the saving in plain language.

Trust is a conversion lever. Reviews, customer photos, a real contact channel and a visible returns policy reduce risk. Do not fake reviews or hide the delivery time. A customer who feels misled may order once and never return.

Checkout friction is a conversion killer. Reduce the number of steps, make the mobile layout work, and make the payment options obvious. Test one change at a time: a new photo, a clearer headline, a different bundle. Measure visits, add-to-cart and orders before and after. Do not change five things and guess which one worked.`,
        takeaways: [
          'Conversion is visits that become orders, not just traffic.',
          'Make the first screen clear: product, audience, price, delivery and benefit.',
          'Use photos, reviews and a visible returns policy to reduce risk.',
          'Reduce checkout steps and test on mobile.',
          'Change one variable at a time and measure the result.',
        ],
        transcript: `Video summary (not verbatim) - Arsh Sanwarwala reviewed 1,000 Shopify stores and identified patterns that separate converting stores from busy ones: clear product pages, strong photos, obvious pricing and delivery, trust signals and a simple mobile checkout. The lesson turns those patterns into a conversion checklist for a MarketSpase storefront.`,
        quiz: [
          {
            q: 'What is conversion?',
            options: ['The percentage of visitors who order', 'The number of followers', 'The number of products listed'],
            answer: 0,
          },
          {
            q: 'What should the first screen of a product page show?',
            options: ['Product, audience, price, delivery and main benefit', 'Only a logo', 'A long company history'],
            answer: 0,
          },
          {
            q: 'How do you reduce buyer risk?',
            options: ['Reviews, real photos and a visible returns policy', 'Hide the delivery time', 'Fake reviews'],
            answer: 0,
          },
          {
            q: 'How should you test conversion changes?',
            options: ['One change at a time and measure', 'Change everything at once', 'Copy a competitor blindly'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Social selling rhythm',
        summary: 'A weekly content and conversation rhythm that builds trust without spamming.',
        video: video('RmwI_QqcPQc', 'How To Market Your Business On Social Media', 'Marley Jaxx', 725),
        body: `Social selling is not posting more. It is showing up consistently with something useful, then starting real conversations with the people who respond. The rhythm matters more than the volume.

Choose one primary platform and one support channel. For many MarketSpase partners, WhatsApp Status is the support channel because it reaches people who already know them. Instagram, Facebook, TikTok or LinkedIn can be the primary discovery platform. Do not try to be everywhere at once.

A simple weekly rhythm: three useful posts, five comments or replies on other people's content, one status or short video series, and one review or customer proof. Each post should do one job: educate, demonstrate, prove or invite a conversation. Not every post needs a link. In fact, most posts should not be a sales link.

Content should sound like you. Use your own words, your own customer stories and your own product experience. A plain photo of a real customer using the product is often more persuasive than a polished graphic. Ask permission before posting a customer's photo or message.

Measure conversations, not likes. A post that gets ten replies and three DMs is better than a post with a thousand views and no conversation. Track which topics produce DMs, store visits and orders, then repeat those topics.`,
        takeaways: [
          'Choose one primary platform and one support channel.',
          'Use a weekly rhythm: three posts, five replies, one status/video and one proof item.',
          'Give every post one job: educate, demonstrate, prove or invite.',
          'Most posts should not be a sales link.',
          'Measure conversations and orders, not likes.',
        ],
        transcript: `Video summary (not verbatim) - Marley Jaxx explains how to market a business on social media by choosing a platform, showing up consistently and creating content that starts conversations. The lesson adapts it into a weekly social selling rhythm for MarketSpase: useful posts, genuine replies, WhatsApp Status, customer proof and a conversation metric.`,
        quiz: [
          {
            q: 'What is social selling?',
            options: ['Building trust through useful content and conversations', 'Posting a sales link every hour', 'Buying followers'],
            answer: 0,
          },
          {
            q: 'How many channels should a beginner focus on?',
            options: ['One primary and one support channel', 'Every platform at once', 'None'],
            answer: 0,
          },
          {
            q: 'What job should each post do?',
            options: ['Educate, demonstrate, prove or invite', 'Confuse the reader', 'Repeat the same price'],
            answer: 0,
          },
          {
            q: 'What should you measure?',
            options: ['Conversations and orders', 'Likes only', 'Follower count only'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Honest claims and compliance',
        summary: 'The claims, disclosures and consent rules that protect customers and your account.',
        video: video('oQhn2MkCyK4', 'FTC Disclosures 101 for Social Media Influencers & Creators', 'Justin Moore', 292),
        body: `Compliance is not a legal afterthought. It is part of how you sell. A claim that is exaggerated can win a sale today and create a refund, a complaint or an account problem tomorrow.

Never guarantee income. Do not say "you will make X" or "this pays for itself in 30 days." Do not imply that recruitment alone creates income. If you share an earning example, make it clear that results vary and that the example is not a promise.

Product claims must be true and supported. If the label says the product supports a benefit, use that language. Do not invent medical, health or performance claims. Do not edit a customer review to say something they did not say. Do not use fake before-and-after photos.

Disclose paid partnerships, affiliate links and free products where required. Use plain language: "I earn a commission if you buy through this link." The disclosure should be easy to see, not hidden in a comment.

Respect privacy and consent. Only contact people who opted in or have a legitimate reason to hear from you. Keep a record of opt-outs. Do not add people to groups without permission. If someone asks you to stop, stop.

When in doubt, ask support before publishing. A short delay is cheaper than a compliance problem.`,
        takeaways: [
          'Never guarantee income or imply recruitment alone creates income.',
          'Use only product claims that are true and supported.',
          'Do not fake or misleadingly edit reviews and photos.',
          'Disclose paid partnerships and affiliate links clearly.',
          'Contact people with consent and honour opt-outs.',
        ],
        transcript: `Video summary (not verbatim) - Justin Moore explains the FTC disclosure basics for social media creators: when a post is an ad, how to make the disclosure clear and why hidden disclosures fail. The lesson applies the same principles to MarketSpase: no income guarantees, no unsupported product claims, clear affiliate disclosures, consent-based contact and honest reviews.`,
        quiz: [
          {
            q: 'Which income claim is acceptable?',
            options: ['No guarantee; results vary and examples are not promises', 'Guaranteed income in 30 days', 'Recruitment alone pays you'],
            answer: 0,
          },
          {
            q: 'What should you do with a product claim?',
            options: ['Use only claims that are true and supported', 'Invent a health benefit', 'Copy an unverified post'],
            answer: 0,
          },
          {
            q: 'How should you disclose an affiliate link?',
            options: ['Clearly and in plain language', 'Hide it in a comment', 'Never disclose it'],
            answer: 0,
          },
          {
            q: 'What should you do when someone opts out?',
            options: ['Stop contacting them and record it', 'Add them to another group', 'Send one more message'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 4. Core: team and sales leadership
  // ---------------------------------------------------------------------------
  {
    key: 'team-sales-leadership',
    legacyTitle: 'Leadership Development',
    title: 'Team & Sales Leadership',
    tagline: 'Coach resellers and suppliers to sell, serve and duplicate without micromanaging.',
    description: `Leadership is a sales skill applied to people. Learn to coach the activity that produces results, onboard a new reseller or supplier in 14 days, run a short weekly sales huddle and delegate outcomes without losing control. Complete all four lessons and pass each quiz. Your leadership milestone is recorded automatically.`,
    milestone: 'leadership',
    sortOrder: 3,
    lessons: [
      {
        title: 'Coach the activity, not just the outcome',
        summary: 'Observe the leading behaviours, give one skill at a time and practise it together.',
        video: video('QvE6SxfwKdY', 'How to Coach Sales Reps Without Micromanaging | Ask Jeb Blount', 'Sales Gravy', 709),
        body: `You cannot coach an order into existence. You can coach the activity that produces orders: product knowledge, conversations, discovery, follow-up, store setup and customer service. Focus on the behaviour, and the result has a chance to follow.

Use a weekly one-to-one. Review the scorecard together. Ask what worked and what got in the way. Then choose one skill to improve this week. Do not list ten problems. One skill, practised, beats ten intentions.

Observe before you advise. Listen to a voice note, read a DM thread, review a product page or watch a role-play. Ask the partner what they noticed first. Self-assessment makes the coaching stick. Then give specific feedback: "Your opening question was strong; the next step was unclear. Let's practise the close."

Coach with questions, not commands. "What would you say if the customer says it's too expensive?" "What proof could you show?" "What is the next action?" When the partner finds the answer, they own it.

Recognise effort and progress, not just results. A partner who made ten calls and got no order may still be doing the right activity. Reward the behaviour you want repeated. Hold accountability with a clear next check-in, not a lecture.`,
        takeaways: [
          'Coach the leading behaviours: knowledge, conversations, discovery, follow-up and store setup.',
          'Use a weekly one-to-one and choose one skill at a time.',
          'Observe a real interaction before giving advice.',
          'Ask questions so the partner owns the answer.',
          'Recognise effort and progress, and set a clear next check-in.',
        ],
        transcript: `Video summary (not verbatim) - Jeb Blount explains how sales managers can coach without micromanaging: focus on observable behaviours, give specific feedback and build a rhythm of practice and accountability. The lesson adapts it to MarketSpase partners and suppliers: weekly one-to-ones, one skill at a time, real conversation reviews and recognition of the activity that produces orders.`,
        quiz: [
          {
            q: 'What should a leader coach?',
            options: ['The activity that produces orders', 'Only the final revenue number', 'The partner’s personality'],
            answer: 0,
          },
          {
            q: 'How many skills should you focus on at once?',
            options: ['One', 'Ten', 'As many as possible'],
            answer: 0,
          },
          {
            q: 'What should you do before giving advice?',
            options: ['Observe a real interaction', 'Assume what happened', 'Wait for a bad month'],
            answer: 0,
          },
          {
            q: 'What should you recognise?',
            options: ['Effort and progress as well as results', 'Only top performers', 'Nothing'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Onboard a new reseller or supplier in 14 days',
        summary: 'A day-by-day checklist that gets a new partner to their first real action.',
        video: video('TKAUFR613cI', 'How to Onboard New Sales Reps Effectively | Train Your Team Fast', 'SOCO/ Sales Training', 1254),
        body: `A new partner who waits a week loses momentum. Onboarding is not a welcome message; it is a short, structured path to the first real action.

Day one: welcome them, confirm their login, help them complete their profile and start KYC. Give them a tour of Products, Prospects and Wallet. Ask why they joined and what they want to earn. Write down one goal.

Days two and three: choose a path. If they want to resell, help them pick three products and set up their storefront. If they want to supply, review their product, stock and fulfilment capability. If they want to build a team, show them the content and invitation basics. Do not make them learn everything.

Days four to seven: first conversations. Help them write a simple message, practise it once and send it to a small, relevant list. Review the replies together. If they get a no, coach the follow-up, not the rejection.

Days eight to fourteen: first sale or first listing. Process one order or publish one product. Review what happened, ask for a review if appropriate, and set the next 30-day goal. Give them one person to ask for help and one weekly check-in.

Use a checklist and keep notes. The goal is not a perfect partner; it is a partner who knows the next action.`,
        takeaways: [
          'Onboarding is a structured path to the first real action, not a welcome message.',
          'Day one: login, profile, KYC, tour and one goal.',
          'Days two to three: choose resale, supply or team path.',
          'Days four to seven: first conversations and review replies together.',
          'Days eight to fourteen: first sale or listing and a 30-day goal.',
        ],
        transcript: `Video summary (not verbatim) - SOCO/Sales Training explains how to onboard new sales reps effectively: give them context, a clear process, early practice and quick feedback instead of dumping information. The lesson turns it into a 14-day MarketSpase checklist covering KYC, storefront or supplier setup, first conversations, first order and a 30-day goal.`,
        quiz: [
          {
            q: 'What is the goal of onboarding?',
            options: ['Get the partner to their first real action', 'Teach every course in one day', 'Collect as many recruits as possible'],
            answer: 0,
          },
          {
            q: 'What should happen on day one?',
            options: ['Login, profile, KYC, tour and one goal', 'A 4-hour product lecture', 'Ask them to recruit five people'],
            answer: 0,
          },
          {
            q: 'What should you do in the first week?',
            options: ['Help them start a few real conversations', 'Wait for them to figure it out alone', 'Give them a 50-page manual'],
            answer: 0,
          },
          {
            q: 'What should you set at the end of 14 days?',
            options: ['A 30-day goal and a weekly check-in', 'A new rank', 'A guaranteed income target'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Run a weekly sales huddle',
        summary: 'A 20-minute meeting that celebrates wins, reviews one number and commits to actions.',
        video: video('vBduQ167Yog', 'How to Run an Effective Sales Meeting in Under 20 Minutes?', 'Alex Berman', 188),
        body: `A sales huddle is short, regular and action-focused. It is not a status report and it is not a training marathon. Twenty minutes is enough if you follow a fixed agenda.

Minute zero to three: one win. Ask one person to share a customer win, a good conversation or a lesson from a no. Keep it specific.

Minute three to eight: one number. Review the team scorecard: conversations, store visits, orders, margin or conversion. Pick the one number that matters most this week. Do not review every metric.

Minute eight to thirteen: one blocker. Ask what is stopping the next order. Group the answers into themes: product knowledge, traffic, follow-up, fulfilment or confidence. Choose one theme to solve.

Minute thirteen to eighteen: one skill. Do a quick role-play or review a real message. Practise the skill, not the theory.

Minute eighteen to twenty: commitments. Each person states one action and one date. The leader records them and follows up in the next huddle. End on time. A meeting that always overruns teaches people to avoid it.`,
        takeaways: [
          'Keep the huddle to 20 minutes with a fixed agenda.',
          'Open with one specific win.',
          'Review one number, not every metric.',
          'Solve one blocker and practise one skill.',
          'End with one action and one date per person.',
        ],
        transcript: `Video summary (not verbatim) - Alex Berman explains how to run an effective sales meeting in under 20 minutes by keeping it focused on wins, numbers, blockers and actions. The lesson adapts the agenda for a MarketSpase team huddle: one win, one number, one blocker, one skill and one commitment per person.`,
        quiz: [
          {
            q: 'How long should a sales huddle be?',
            options: ['About 20 minutes', 'At least two hours', 'All day'],
            answer: 0,
          },
          {
            q: 'How many numbers should you review?',
            options: ['One that matters most this week', 'Every number available', 'None'],
            answer: 0,
          },
          {
            q: 'What should you do with a blocker?',
            options: ['Choose one theme to solve', 'Ignore it', 'Blame the team'],
            answer: 0,
          },
          {
            q: 'How should the huddle end?',
            options: ['One action and one date per person', 'With a vague motivational speech', 'With no follow-up'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Duplicate and delegate',
        summary: 'Document the method, delegate outcomes and coach the next leader.',
        video: video('SI6cOkDOoyE', 'How to Delegate Effectively as a Leader (Delegate the RIGHT WAY!)', 'Kara Ronin', 504),
        body: `Duplication happens when someone else can run the method without you in the room. Delegation is how you get there. But delegation without training is abandonment.

Start by documenting the method. Write the steps for the task: how to onboard a partner, how to process an order, how to run a huddle, how to handle a return. Keep it short enough to use. A checklist beats a perfect manual nobody reads.

Choose the right person. Delegation is a development tool, not a way to dump work. Match the task to the person's skill and willingness. Explain why the task matters, what good looks like, when it is due and what authority they have. Ask them to repeat it back.

Delegate outcomes, not just tasks. "Own the first-week onboarding for the next three partners; here is the checklist and the success measure" is clearer than "send these messages." Agree on check-in points and what decisions they can make alone. Do not hover, and do not disappear.

Measure and coach. Review the outcome, give specific feedback and ask what they learned. If it worked, hand over more. If it did not, fix the system before blaming the person. The goal is a leader who can repeat the method, not a helper who waits for instructions.`,
        takeaways: [
          'Duplication means someone else can run the method without you.',
          'Document the steps in a short checklist.',
          'Match the task to the person and explain why, what, when and authority.',
          'Delegate outcomes with check-ins, not tasks with silence.',
          'Review, coach and hand over more when the outcome is proven.',
        ],
        transcript: `Video summary (not verbatim) - Kara Ronin explains how to delegate effectively: choose the right task and person, explain the outcome and authority, agree on check-ins and avoid micromanaging. The lesson applies it to MarketSpase leadership: document the method, delegate an outcome, coach the result and build a partner who can duplicate it.`,
        quiz: [
          {
            q: 'What does duplication require?',
            options: ['Someone else can run the method without you', 'You do everything yourself', 'A secret method'],
            answer: 0,
          },
          {
            q: 'What should you document?',
            options: ['A short checklist of the steps', 'Nothing', 'Only the final result'],
            answer: 0,
          },
          {
            q: 'What should you delegate?',
            options: ['An outcome with clear authority and check-ins', 'A vague task with no context', 'Only the boring work'],
            answer: 0,
          },
          {
            q: 'What should you do after the delegation?',
            options: ['Review, coach and hand over more if it worked', 'Take the task back immediately', 'Ignore the result'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 5. Elective: social selling and content
  // ---------------------------------------------------------------------------
  {
    key: 'social-selling-content',
    title: 'Social Selling & Content',
    tagline: 'Build trust, create useful content and start conversations without spamming.',
    description: `Social selling is the skill of turning attention into conversations and conversations into customers. Build a personal brand people trust, choose content pillars, create short-form video and WhatsApp Status, start DMs without spamming, and use social proof honestly. This is an elective and does not change your rank. Complete the lessons and quizzes at your own pace.`,
    milestone: null,
    sortOrder: 4,
    lessons: [
      {
        title: 'Build a personal brand people trust',
        summary: 'A clear promise, consistent profiles and proof that you do what you say.',
        video: video('YH_SOcajo7g', 'If I Started Social Media In 2026, I\'d Do This', 'GaryVee', 469),
        body: `A personal brand is not a logo. It is the promise people expect when they see your name. It has three parts: what you help with, who you help and why they should believe you. If those three answers are unclear, more posting will not fix it.

Write a one-line promise: "I help [who] solve [problem] with [product or approach]." Keep it specific enough to be useful and broad enough to grow. Put it in your bio, your pinned post and your storefront. Use the same photo, name and link everywhere so people recognise you.

Choose a point of view. What do you believe about your product category that most people get wrong? What should a customer insist on before buying? A clear point of view attracts the right people and filters out the wrong ones. It also gives you endless content.

Show your work. Document the products you test, the customers you help and the lessons you learn. You do not need to be an expert; you need to be a useful step ahead of the person you are helping. Honesty about what you are learning builds more trust than a polished highlight reel.

Trust signals matter: real reviews, clear delivery and return rules, a real contact channel and consistent behaviour. If you promise a reply by noon, reply by noon. Your brand is the sum of the promises you keep.`,
        takeaways: [
          'A personal brand is a promise, not a logo.',
          'Write a one-line promise: who you help, what problem and how.',
          'Choose a clear point of view that attracts the right people.',
          'Document your work and be honest about what you are learning.',
          'Keep promises and use real trust signals.',
        ],
        transcript: `Video summary (not verbatim) - GaryVee explains how he would start social media today: pick a platform, document what you are doing, stay consistent and build trust through useful content rather than chasing perfection. The lesson turns that into a personal brand promise, a point of view and a set of trust signals for a MarketSpase partner.`,
        quiz: [
          {
            q: 'What is a personal brand?',
            options: ['The promise people expect when they see your name', 'A logo', 'A follower count'],
            answer: 0,
          },
          {
            q: 'What should a one-line promise include?',
            options: ['Who you help, the problem and how', 'Your life story', 'Every product you sell'],
            answer: 0,
          },
          {
            q: 'Why choose a point of view?',
            options: ['It attracts the right people and gives you content', 'It makes everyone agree with you', 'It hides your product'],
            answer: 0,
          },
          {
            q: 'What builds trust?',
            options: ['Real reviews, clear rules and kept promises', 'Fake followers', 'Exaggerated claims'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Content pillars for products and proof',
        summary: 'Four repeatable content buckets and a simple weekly calendar.',
        video: video('-uYTpGonmoI', 'How to Create Content Pillars for Your Social Media Strategy', 'Amber Figlow', 569),
        body: `Content pillars are the recurring themes you talk about. They stop you from staring at a blank screen and help your audience know what to expect. Four pillars are enough for most product sellers.

Pillar one: educate. Teach the customer something useful about the problem, the category or how to choose. Pillar two: demonstrate. Show the product in use, the before and after, the setup or the comparison. Pillar three: prove. Share reviews, customer photos, order counts, behind-the-scenes fulfilment or a real result. Pillar four: personal. Show who you are, why you sell this product and what you are learning.

Use an 80/20 mix: most content should be useful or proof, not a direct sales link. A simple weekly calendar could be: Monday educate, Wednesday demonstrate, Friday prove, Sunday personal or a status recap. You do not need a post every day.

Repurpose one idea across formats. A customer question can become a short video, a carousel, a WhatsApp Status and a DM reply. Write the idea once, then adapt it. Consistency comes from a system, not from inspiration.

Every post should have one call to action. It can be "comment with your question," "save this," "reply for the link" or "visit the store." One CTA is clear; five CTAs are noise.`,
        takeaways: [
          'Use four pillars: educate, demonstrate, prove and personal.',
          'Keep an 80/20 mix of value and direct selling.',
          'Plan a simple weekly calendar instead of posting daily.',
          'Repurpose one idea across formats.',
          'Give every post one clear call to action.',
        ],
        transcript: `Video summary (not verbatim) - Amber Figlow explains how content pillars simplify social media planning and keep your content aligned with your audience. The lesson defines four MarketSpase pillars (educate, demonstrate, prove and personal), gives a weekly calendar and shows how to repurpose one idea across formats without turning every post into a sales link.`,
        quiz: [
          {
            q: 'What are content pillars?',
            options: ['Recurring themes you talk about', 'Physical posts', 'Paid ads'],
            answer: 0,
          },
          {
            q: 'Which four pillars are recommended?',
            options: ['Educate, demonstrate, prove and personal', 'Price, pressure, promotion and panic', 'News, sports, weather and music'],
            answer: 0,
          },
          {
            q: 'What is a healthy value-to-sales mix?',
            options: ['About 80/20', '100% sales links', 'Never mention the product'],
            answer: 0,
          },
          {
            q: 'How many calls to action should a post have?',
            options: ['One', 'Five', 'None'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Short-form video and WhatsApp Status',
        summary: 'A repeatable format for vertical video and a daily Status rhythm that feels human.',
        video: video('8ZsQIa-LBIQ', 'How to Make Your Short Form Content go Viral on Every Platform', 'HubSpot Marketing', 758),
        body: `Short-form video works when it is simple, specific and watchable without sound. You do not need a studio. You need a clear idea, decent light and a reason to keep watching.

Use a four-part structure. Hook: the first two seconds state the problem or the surprising result. Context: one sentence explaining who this is for. Value: demonstrate the product, the tip or the proof. CTA: tell the viewer what to do next. Keep one video to one idea. If you have three ideas, make three videos.

Film vertical. Use captions because many people watch on mute. Keep the product in frame and show it being used. A real customer story is stronger than a scripted ad. Keep the language plain and avoid claims you cannot support.

WhatsApp Status is a conversation channel, not a billboard. Post three to five frames a day at most. A good sequence: a question or poll, a product demo, a customer proof, a behind-the-scenes moment and a soft CTA. Do not post the same sales flyer every day. Reply to every reaction; that is where the conversation starts.

Batch your recording once a week. Record five to seven short clips, then post them across the week. Keep a folder of customer questions and product demonstrations. The best content answers a question a real customer already asked.`,
        takeaways: [
          'Use a four-part short video: hook, context, value and CTA.',
          'One video, one idea; film vertical and add captions.',
          'WhatsApp Status works best as three to five varied frames, not a daily flyer.',
          'Reply to reactions and turn them into conversations.',
          'Batch-record and reuse real customer questions.',
        ],
        transcript: `Video summary (not verbatim) - HubSpot Marketing explains the structure of short-form content that performs: a strong hook, a clear context, useful value and a call to action, with captions and platform-native formatting. The lesson adapts it to MarketSpase product videos and a WhatsApp Status rhythm built on demonstrations, proof and replies rather than repeated sales flyers.`,
        quiz: [
          {
            q: 'What are the four parts of a short video?',
            options: ['Hook, context, value and CTA', 'Intro, logo, music and outro', 'Price, discount, countdown and close'],
            answer: 0,
          },
          {
            q: 'How many ideas should one video cover?',
            options: ['One', 'Three', 'As many as possible'],
            answer: 0,
          },
          {
            q: 'Why add captions?',
            options: ['Many people watch on mute', 'To make the video longer', 'To hide the product'],
            answer: 0,
          },
          {
            q: 'How should you use WhatsApp Status?',
            options: ['Three to five varied frames and reply to reactions', 'Post the same flyer every hour', 'Only post payment links'],
            answer: 0,
          },
        ],
      },
      {
        title: 'DMs and comments without spamming',
        summary: 'Permission-based outreach that starts with context, not a copy-paste pitch.',
        video: video('a4QDpAYEh1Q', 'The Instagram DM Strategy That Got Me Over 6,300 New Leads & $440K In Sales', 'Alex Cattoni', 1020),
        body: `A DM is a conversation, not a billboard. The fastest way to lose trust is to send a copy-paste pitch to someone who never asked for it. The fastest way to start a real conversation is to engage with context first.

Before you DM, engage. Comment on a post, reply to a story or share something useful. Then open with a specific reason: "I saw your question about [topic] and I have a simple answer" or "Your post about [topic] reminded me of this." Do not pretend you have been following someone if you have not.

Ask one question. Do not send a paragraph. If they reply, continue the conversation. Share the product link only when they ask for it or when it directly answers their question. A link in the first message feels like spam; a link after a real exchange feels like help.

Respect the no. If someone says they are not interested, thank them and stop. If they ask you to stop messaging, stop and record it. Do not move to another platform to continue. Consent is the line between social selling and harassment.

Track your conversations. Note who replied, what they asked and the next follow-up. A small list of real conversations is more valuable than a huge list of unanswered DMs.`,
        takeaways: [
          'Engage with context before sending a DM.',
          'Open with a specific reason, not a copy-paste pitch.',
          'Ask one question and keep the first message short.',
          'Share the link only when it answers a question.',
          'Respect no and record opt-outs.',
        ],
        transcript: `Video summary (not verbatim) - Alex Cattoni explains an Instagram DM strategy built on engagement, personalisation and a real conversation rather than mass copy-paste messages. The lesson adapts it to MarketSpase: engage first, open with context, ask one question, share the link only when it helps and respect every no.`,
        quiz: [
          {
            q: 'What should you do before sending a DM?',
            options: ['Engage with the person’s content and find context', 'Send the same pitch to everyone', 'Buy followers'],
            answer: 0,
          },
          {
            q: 'How long should the first message be?',
            options: ['Short, with one question', 'A long paragraph with five links', 'Only a price list'],
            answer: 0,
          },
          {
            q: 'When should you share a product link?',
            options: ['When it answers a question or they ask', 'In the first message always', 'Never'],
            answer: 0,
          },
          {
            q: 'What should you do when someone says no?',
            options: ['Thank them and stop', 'Message them from another account', 'Add them to a group'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Social proof, reviews and testimonials',
        summary: 'How to collect, display and use real proof without faking it.',
        video: video('LLG657hQBh4', 'Social Proof: The BILLION DOLLAR Marketing Psychology Hack to Increase Sales', 'Psychology of Business & Money', 478),
        body: `Social proof lowers risk. A new customer cannot touch the product or meet you, so they look for evidence that other people bought, used and were satisfied. Your job is to make that evidence easy to find and impossible to fake.

Collect proof at the right moment. Ask after delivery, after a positive reply or after a customer reorders. A simple request works: "If you are happy with it, could you send a one-line review and a photo? It helps the next customer decide." Make it easy and never pressure.

Use different types of proof. A short written review, a photo of the product in use, a video testimonial, a before-and-after where appropriate, an order count or a repeat-purchase story. Match the proof to the claim. A durability claim needs a long-term review, not a first-day photo.

Display proof where the decision happens: the product page, the storefront home, your WhatsApp Status and your DM replies. Keep it honest. Do not edit a review to change its meaning, do not invent a customer and do not use a paid review without disclosure.

Reviews are also feedback. If a customer complains, respond publicly and fix it. A handled complaint can build more trust than a perfect review. Never delete a legitimate negative review to look perfect; future customers will notice.`,
        takeaways: [
          'Social proof reduces the risk of buying from someone new.',
          'Ask for reviews after delivery or a positive experience.',
          'Use reviews, photos, videos and repeat-purchase stories.',
          'Match the proof to the specific claim.',
          'Never fake, edit misleadingly or hide legitimate complaints.',
        ],
        transcript: `Video summary (not verbatim) - The Psychology of Business & Money explains why social proof influences buying decisions and how reviews, testimonials and visible customer behaviour reduce perceived risk. The lesson applies it to MarketSpase: ask at the right moment, use real photos and reviews, display proof where the decision happens and handle negative feedback honestly.`,
        quiz: [
          {
            q: 'Why does social proof work?',
            options: ['It lowers the customer’s perceived risk', 'It guarantees income', 'It replaces the product'],
            answer: 0,
          },
          {
            q: 'When should you ask for a review?',
            options: ['After delivery or a positive experience', 'Before they buy', 'Only after they complain'],
            answer: 0,
          },
          {
            q: 'What kind of proof should you use?',
            options: ['Proof that matches the specific claim', 'Any random testimonial', 'A fake review'],
            answer: 0,
          },
          {
            q: 'How should you handle a legitimate negative review?',
            options: ['Respond, fix the issue and keep it visible', 'Delete it and pretend it never happened', 'Argue with the customer'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 6. Elective: digital marketing
  // ---------------------------------------------------------------------------
  {
    key: 'digital-marketing-basics',
    title: 'Digital Marketing Basics',
    tagline: 'Storefront, SEO, Meta ads, email and measurement for product sellers.',
    description: `Digital marketing is how you get the right people to your storefront and measure what happens next. Learn landing-page fundamentals, search and SEO basics, an introduction to Meta ads, email and SMS follow-up, and how to track links with UTMs and analytics. This is an elective and does not change your rank.`,
    milestone: null,
    sortOrder: 5,
    lessons: [
      {
        title: 'Storefront and landing-page fundamentals',
        summary: 'One promise, one product, one call to action and no unnecessary friction.',
        video: video('KqamhlrLcJg', 'How to Create Shopify Landing Pages That Boost Sales', 'Ecom Mastery', 722),
        body: `A landing page has one job: turn a specific visitor into a specific action. A storefront has a broader job: help a visitor browse and buy. Do not confuse the two. If you are sending traffic from a single post or ad, use a focused landing page or product page, not the whole store.

The first screen should answer four questions: What is this? Who is it for? How much is it? What happens after I click? Use a clear headline, a real product photo and a visible price. Put the main benefit in plain language, not a slogan.

Build trust before the buy button. Show reviews, delivery expectations, the return rule and a real contact channel. If delivery takes five days, say five days. If the product has a limitation, say it. Hidden information creates refunds.

Keep the page fast and mobile-first. Large images, pop-ups and too many choices slow people down. One primary call to action is enough. Remove links that lead away from the decision unless they help the customer decide.

Test one change at a time: the headline, the hero photo, the price presentation or the CTA. Measure visits, add-to-cart and orders. A page that looks better but converts worse is not an improvement.`,
        takeaways: [
          'A landing page has one visitor, one promise and one action.',
          'Answer what, who, price and next step in the first screen.',
          'Show reviews, delivery and returns before the buy button.',
          'Keep it fast, mobile-first and free of unnecessary links.',
          'Test one change at a time and measure conversion.',
        ],
        transcript: `Video summary (not verbatim) - Ecom Mastery explains the structure of a Shopify landing page that sells: a clear promise, a strong hero section, product proof, simple pricing and a single call to action. The lesson adapts it to MarketSpase storefronts and product pages, with a checklist for trust, mobile speed and one-change-at-a-time testing.`,
        quiz: [
          {
            q: 'What is the job of a landing page?',
            options: ['Turn a specific visitor into a specific action', 'Show every product you sell', 'Tell your life story'],
            answer: 0,
          },
          {
            q: 'What should the first screen answer?',
            options: ['What, who, price and next step', 'Only the brand name', 'Your follower count'],
            answer: 0,
          },
          {
            q: 'What builds trust before the buy button?',
            options: ['Reviews, delivery expectations and returns', 'Hidden fees', 'Fake urgency'],
            answer: 0,
          },
          {
            q: 'How should you test changes?',
            options: ['One change at a time and measure', 'Change everything at once', 'Copy a competitor without measuring'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Search and SEO basics for product listings',
        summary: 'Use the words customers search, write clear listings and measure impressions and clicks.',
        video: video('EJj4CpzawPI', 'Learn 80% of SEO in 14 Minutes', 'Ahrefs', 872),
        body: `SEO is the work of helping the right customer find your product page through search. You do not need to be an expert. You need to use the words customers actually type, make the page useful and keep it technically clean.

Start with keyword research. Write down the problem, the product category and the way a customer would describe it. Use the search bar suggestions, related searches and your own customer messages. A keyword is not a magic phrase; it is the language of the customer.

Put the keyword in the title, the first paragraph, the product description and the image alt text. Write for a human first. A title stuffed with keywords reads like spam and converts poorly. Use one primary keyword and a few natural variations.

Structure the page: a clear H1, short paragraphs, bullet points for specifications, photos with descriptive alt text and a FAQ section that answers real questions. Add internal links to related products or guides. If you serve a local area, mention the city and state naturally.

Measure impressions, clicks and orders. If impressions are low, the page may not be indexed or the keyword may be wrong. If impressions are high but clicks are low, improve the title and description. If clicks are high but orders are low, improve the page, price or trust signals.`,
        takeaways: [
          'Use the words customers actually search.',
          'Put the primary keyword in the title, description and alt text naturally.',
          'Write for humans first; keyword stuffing hurts conversion.',
          'Structure the page with headings, specs, photos and an FAQ.',
          'Measure impressions, clicks and orders to diagnose the problem.',
        ],
        transcript: `Video summary (not verbatim) - Ahrefs explains the fundamentals of SEO: keyword research, search intent, on-page structure, internal links and measuring results. The lesson adapts it to MarketSpase product listings: use customer language, write clear titles and descriptions, add descriptive image text and diagnose performance through impressions, clicks and orders.`,
        quiz: [
          {
            q: 'What is a keyword?',
            options: ['The language a customer uses to search', 'A secret code', 'A paid ad'],
            answer: 0,
          },
          {
            q: 'Where should the primary keyword appear?',
            options: ['Title, first paragraph, description and image alt text', 'Only in a hidden tag', 'Nowhere'],
            answer: 0,
          },
          {
            q: 'What should you write for first?',
            options: ['A human reader', 'A search engine only', 'Your competitor'],
            answer: 0,
          },
          {
            q: 'What does high impressions but low clicks suggest?',
            options: ['Improve the title and description', 'The product is sold out', 'SEO is impossible'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Introduction to Meta ads',
        summary: 'Objective, audience, budget, creative and landing page — the five levers of a small test.',
        video: video('p8pthMjKKXk', 'What You NEED To Know To Get Started With Facebook Ads', 'Ben Heath', 676),
        body: `Meta ads can bring targeted traffic to a product page, but they are not a magic switch. Start with a small test, a clear objective and a landing page that can convert.

Choose the objective that matches the action you want: traffic, engagement or sales. For a first test, a sales or conversion objective is usually better than raw traffic if the pixel and events are set up. If you are not tracking conversions yet, start with traffic and learn from the click-through and landing-page behaviour.

Define the audience. Start with a broad audience and let the platform learn, or use a narrow interest audience if you have a clear niche. Do not stack ten interests and call it targeting. Exclude existing customers if you are measuring new demand.

Budget for a test, not a gamble. Decide the maximum you are willing to spend to learn, and do not increase it because you are anxious. Two or three creatives with one clear message are enough for a first test. Use real product photos and a short video if you have one.

The landing page is part of the ad. If the ad promises one thing and the page says another, the ad fails. Match the headline, image and offer. Measure cost per click, cost per order and return on ad spend. A cheap click that never buys is expensive.`,
        takeaways: [
          'Start with a small test, not a large budget.',
          'Choose an objective that matches the action you want.',
          'Keep the audience simple and the creative focused.',
          'Match the ad promise to the landing page.',
          'Measure cost per order and return on ad spend, not just clicks.',
        ],
        transcript: `Video summary (not verbatim) - Ben Heath explains the basics of getting started with Facebook ads: campaign objective, audience, budget, creative and the landing page. The lesson adapts it to MarketSpase product sellers, with a small-test framework and the metrics that matter: cost per click, cost per order and return on ad spend.`,
        quiz: [
          {
            q: 'How should you start with Meta ads?',
            options: ['A small test with a clear objective', 'A large budget on day one', 'Ten audiences at once'],
            answer: 0,
          },
          {
            q: 'What should the landing page do?',
            options: ['Match the ad promise and offer', 'Contradict the ad', 'Show every product'],
            answer: 0,
          },
          {
            q: 'Which metric matters more than clicks?',
            options: ['Cost per order and return on ad spend', 'Likes', 'Impressions only'],
            answer: 0,
          },
          {
            q: 'Why keep the audience simple?',
            options: ['It gives the platform room to learn', 'It guarantees sales', 'It hides the product'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Email and SMS follow-up',
        summary: 'Build a consented list and use a simple welcome, cart, post-purchase and reorder sequence.',
        video: video('94gHaHKmD4Q', 'Email Marketing For Beginners | 5 Tips & Examples For Success', 'HubSpot Marketing', 381),
        body: `Email and SMS are owned channels. Unlike social media, you do not depend on an algorithm to reach your list. That makes them valuable for follow-up, but only if the list is built with consent.

Collect contacts with a clear reason: a welcome offer, a product guide, an order update or a restock alert. Never buy a list or add people who did not ask. Include an unsubscribe link and honour it immediately. For SMS, keep messages short and identify yourself.

Use four simple sequences. Welcome: thank the new subscriber and give the promised resource. Abandoned cart: remind them of the product and answer a common objection. Post-purchase: confirm the order, explain delivery and ask for a review after it arrives. Reorder: remind them when the product is likely to run out or when a related product makes sense.

Keep each message focused on one action. Write a clear subject line, a short body and one button. Personalise with the customer's name and purchase history when you can. Do not send every day. A useful message once a week is better than a noisy one every morning.

Measure opens, clicks, orders and unsubscribes. If unsubscribes rise, reduce frequency or improve relevance. If opens are low, test the subject line. If clicks are low, check the offer and the button.`,
        takeaways: [
          'Email and SMS are owned channels; use them with consent.',
          'Never buy a list or add people without permission.',
          'Use welcome, abandoned cart, post-purchase and reorder sequences.',
          'Keep each message to one clear action.',
          'Measure opens, clicks, orders and unsubscribes.',
        ],
        transcript: `Video summary (not verbatim) - HubSpot Marketing explains email marketing basics: build a consented list, write clear subject lines, keep the message focused and measure engagement. The lesson adapts it to MarketSpase with four sequences (welcome, abandoned cart, post-purchase and reorder) and the same consent and measurement discipline for SMS.`,
        quiz: [
          {
            q: 'How should you build a list?',
            options: ['With consent and a clear reason', 'By buying contacts', 'By adding everyone you know'],
            answer: 0,
          },
          {
            q: 'Which sequence confirms delivery and asks for a review?',
            options: ['Post-purchase', 'Welcome', 'Abandoned cart'],
            answer: 0,
          },
          {
            q: 'How many actions should one message have?',
            options: ['One', 'Five', 'None'],
            answer: 0,
          },
          {
            q: 'What should you do when someone unsubscribes?',
            options: ['Honour it immediately', 'Add them to another list', 'Send one more email'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Measure what works: links, UTMs and analytics',
        summary: 'Use UTM tags and a weekly report to know which channel actually produces orders.',
        video: video('Fl5OcKM22Ro', 'UTM parameters in Google Analytics 4 || GA4 campaign tracking with UTMs', 'Analytics Mania', 808),
        body: `If you cannot tell which link produced an order, you are guessing. UTM parameters are tags added to a URL so your analytics can identify the source, medium, campaign and content that brought the visitor.

A UTM link looks like this: your store product URL followed by ?utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=reel1. Use lowercase, consistent names and a simple spreadsheet to track them. If you use the same source name in different ways, your reports will split the same channel into pieces.

Tag every link you control: social posts, WhatsApp broadcasts, email, SMS, ads and partner shares. Do not tag links you do not control. Use a short link if the full URL looks messy, but make sure the redirect preserves the UTM parameters.

Review a weekly report: sessions by source, conversion rate, orders, revenue and margin. Compare channels fairly. A channel with cheap traffic but no orders is not cheap. A channel with expensive traffic but high repeat orders may be profitable.

Use the data to make one decision each week: double down, fix the landing page or stop the channel. Do not change everything at once. Measurement is only useful if it leads to a decision.`,
        takeaways: [
          'UTMs identify the source, medium, campaign and content of a visit.',
          'Use lowercase, consistent names and a tracking spreadsheet.',
          'Tag every link you control, including social, email, SMS and ads.',
          'Review sessions, conversion, orders, revenue and margin weekly.',
          'Make one decision from the data each week.',
        ],
        transcript: `Video summary (not verbatim) - Analytics Mania explains how UTM parameters work in Google Analytics 4 and how to build consistent campaign links. The lesson adapts it to MarketSpase: tag social, WhatsApp, email, SMS and ad links, keep naming consistent, review a weekly channel report and use the data to double down, fix or stop.`,
        quiz: [
          {
            q: 'What do UTM parameters identify?',
            options: ['Source, medium, campaign and content', 'The customer’s bank account', 'The supplier’s profit'],
            answer: 0,
          },
          {
            q: 'How should you name UTM values?',
            options: ['Lowercase and consistent', 'Randomly each time', 'With spaces and capital letters'],
            answer: 0,
          },
          {
            q: 'Which links should you tag?',
            options: ['Links you control: social, email, SMS and ads', 'Only links you do not control', 'No links'],
            answer: 0,
          },
          {
            q: 'What should you do with the weekly report?',
            options: ['Make one decision: double down, fix or stop', 'Ignore it', 'Change everything at once'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 7. Elective: drop-shipping and supplier playbook
  // ---------------------------------------------------------------------------
  {
    key: 'drop-shipping-supplier-playbook',
    title: 'Drop-Shipping & Supplier Playbook',
    tagline: 'Source products, set margins, fulfil orders and handle returns like a professional.',
    description: `Drop-shipping works when the product, supplier and promises are reliable. Learn how to choose products and set margins, set supplier standards and listing quality, manage stock and delivery expectations, handle returns and customer service, and understand escrow, fees and supplier payouts. This is an elective and does not change your rank.`,
    milestone: null,
    sortOrder: 6,
    lessons: [
      {
        title: 'Choosing products and setting margins',
        summary: 'Demand, competition, supplier reliability and a margin that survives fees, delivery and returns.',
        video: video('lsDlihWbg9I', 'Easiest Way To Find Winning Products For Beginners In 2026', 'Jensen Tung', 674),
        body: `A winning product is not just a product that looks interesting. It solves a real problem, has demand, can be delivered reliably and leaves a margin after every cost. Start with those four tests.

Demand: are people already searching for or talking about this problem? Competition: are other sellers offering it, and can you differentiate on service, bundle or proof? Supplier reliability: can the supplier ship on time, with tracking and consistent quality? Margin: does the price survive product cost, platform fees, delivery, returns and your time?

Calculate the real margin. Take the customer price, subtract the supplier or product cost, the platform fee, the delivery cost you absorb and an allowance for returns. If the result is thin, do not rely on volume to save it. A product with a healthy margin can survive a bad month; a thin-margin product cannot.

Start with three to five products, not fifty. Choose products you can explain, photograph and support. Avoid fragile, expensive or regulated products until you have experience. If you cannot answer a basic customer question about the product, do not list it.

Validate before you buy stock. Share the product, collect questions, take pre-orders only where the rules allow, and test a small quantity. The market tells you faster than your imagination.`,
        takeaways: [
          'Test demand, competition, supplier reliability and margin.',
          'Calculate margin after product cost, fees, delivery and returns.',
          'Start with three to five products you can explain and support.',
          'Avoid fragile, expensive or regulated products as a beginner.',
          'Validate demand before buying stock.',
        ],
        transcript: `Video summary (not verbatim) - Jensen Tung explains how to find winning products by looking at demand, competition and what is already selling, rather than guessing. The lesson adapts it to MarketSpase with a four-test filter: demand, competition, supplier reliability and real margin after fees, delivery and returns.`,
        quiz: [
          {
            q: 'What makes a winning product?',
            options: ['Demand, competition, supplier reliability and margin', 'A random trend', 'The cheapest price only'],
            answer: 0,
          },
          {
            q: 'What should margin include?',
            options: ['Product cost, fees, delivery and a returns allowance', 'Only the product cost', 'Only the platform fee'],
            answer: 0,
          },
          {
            q: 'How many products should a beginner start with?',
            options: ['Three to five', 'Fifty', 'One hundred'],
            answer: 0,
          },
          {
            q: 'What should you do before buying stock?',
            options: ['Validate demand', 'Buy as much as possible', 'Copy a competitor exactly'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Supplier standards and listing quality',
        summary: 'A supplier checklist and a product page that tells the truth before the customer buys.',
        video: video('bKdYlonknME', 'How To Find Dropshipping Suppliers In 2026 (Agents, 3pl, & Custom Products)', 'Austin Rabin', 654),
        body: `Your supplier is part of your customer experience. If the supplier ships late or sends a poor-quality product, the customer blames your store, not the supplier. Choose and manage suppliers with the same care you use to choose products.

Use a supplier checklist. Can they confirm stock? What is the processing time? Do they provide tracking? How do they package the product? What is their return policy? Can they handle a replacement quickly? Do they have a backup for busy periods? Ask for a sample before you list a high-value product.

Write a listing that tells the truth. The title should say what the product is and who it is for. The description should include dimensions, materials, what is in the box, delivery expectations and care instructions. Use real photos, not only supplier images. Add a returns line and a contact path.

Set clear fulfilment expectations in the listing. Processing time and delivery time are different. If the supplier takes three days to ship and the courier takes five, say eight days, not three. Under-promise and over-deliver; the reverse creates refunds.

Have a backup supplier for your best-selling product. A single point of failure is a business risk. Review supplier performance monthly: late shipments, defects, returns and response time. A cheap supplier with bad fulfilment is expensive.`,
        takeaways: [
          'Your supplier is part of your customer experience.',
          'Use a checklist: stock, processing time, tracking, packaging, returns and backups.',
          'Write listings with real specs, photos, delivery expectations and returns.',
          'Distinguish processing time from delivery time.',
          'Keep a backup supplier and review performance monthly.',
        ],
        transcript: `Video summary (not verbatim) - Austin Rabin explains how to find and evaluate Shopify suppliers, including agents, 3PLs and third-party suppliers. The lesson turns it into a supplier checklist for MarketSpase: stock accuracy, processing time, tracking, packaging, returns and backup capacity, plus a listing-quality checklist that tells the customer the truth.`,
        quiz: [
          {
            q: 'Why does supplier quality matter?',
            options: ['The customer blames your store when fulfilment fails', 'It only affects the supplier', 'It does not matter'],
            answer: 0,
          },
          {
            q: 'What should a supplier checklist include?',
            options: ['Stock, processing time, tracking, packaging, returns and backups', 'Only the price', 'Only the supplier’s logo'],
            answer: 0,
          },
          {
            q: 'What is the difference between processing and delivery time?',
            options: ['Processing is before dispatch; delivery is after dispatch', 'They are the same', 'Delivery is before payment'],
            answer: 0,
          },
          {
            q: 'Why keep a backup supplier?',
            options: ['To avoid a single point of failure', 'To confuse customers', 'To increase prices'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Stock, fulfilment and delivery expectations',
        summary: 'What happens after checkout, who ships, and how to communicate a delay before it becomes a complaint.',
        video: video('WkUkzdMnRHo', 'How To Fulfill Your Dropshipping Orders (Easiest Way)', 'Ac Hampton', 259),
        body: `Fulfilment starts before the order. Check that the supplier has stock, confirm the processing time and make sure the delivery promise on the listing is realistic. If stock is tracked, checkout reserves it. If the supplier cannot fulfil, the order should not be accepted.

After checkout, the order moves through processing, dispatch, transit and delivery. The customer should know what stage they are in. Send a confirmation with the order details, a dispatch message with tracking and a delivery follow-up. If there is a delay, tell the customer before they ask. A proactive delay message protects trust; silence destroys it.

Split orders by supplier when necessary. If a cart contains products from more than one supplier, the checkout may create one order per supplier group and charge delivery per group. Explain this clearly so the customer is not surprised by two deliveries.

Track exceptions. A late shipment, a lost parcel, a wrong item or a damaged product needs an owner and a deadline. Do not wait for the customer to chase you. Contact the supplier, open the courier case and update the customer with the next date.

Review fulfilment weekly: late orders, delivery time, tracking coverage and customer contacts. A small delay handled well is a customer-service win. A small delay ignored is a refund and a bad review.`,
        takeaways: [
          'Confirm stock, processing time and a realistic delivery promise before listing.',
          'Send confirmation, dispatch and delivery updates.',
          'Tell the customer about a delay before they ask.',
          'Explain split supplier orders and delivery charges clearly.',
          'Track exceptions and review late orders weekly.',
        ],
        transcript: `Video summary (not verbatim) - Ac Hampton shows how to fulfil drop-shipping orders by passing the order to the supplier and keeping the customer informed. The lesson adapts it to MarketSpase: stock reservation, processing versus delivery time, split supplier orders, tracking updates and proactive delay communication.`,
        quiz: [
          {
            q: 'When does fulfilment start?',
            options: ['Before the order, when you confirm stock and delivery promises', 'After the customer complains', 'When the supplier feels like it'],
            answer: 0,
          },
          {
            q: 'What should you do if there is a delay?',
            options: ['Tell the customer before they ask', 'Stay silent', 'Blame the customer'],
            answer: 0,
          },
          {
            q: 'Why can a cart create multiple orders?',
            options: ['Products come from different suppliers', 'The customer has two names', 'The platform is broken'],
            answer: 0,
          },
          {
            q: 'What should you review weekly?',
            options: ['Late orders, delivery time, tracking and customer contacts', 'Only revenue', 'Only followers'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Returns, refunds and customer service',
        summary: 'A clear policy, a fast process and a response that turns a complaint into trust.',
        video: video('ZK1Rb7ba65E', 'how i handle returns & refunds for my dropshipping stores.', 'taysthetic.', 961),
        body: `Returns are part of selling. A clear policy and a fast process protect the customer, the supplier and your reputation. A vague policy creates arguments; a generous but bounded policy creates trust.

Write the policy before you sell. State the return window, the condition the product must be in, who pays return delivery and how long a refund takes. Put it on the product page and in the order confirmation. If the product is personalised or hygiene-sensitive, say so clearly before checkout.

Make the process easy. Give the customer one place to request a return, ask for the order number and a photo if needed, and respond within one business day. Approve or decline with a reason. If you approve, send the return instructions and track the refund. Do not make the customer chase you.

Own the problem. If the supplier sent the wrong item or the product arrived damaged, do not blame the customer. Replace or refund according to the policy, then recover from the supplier. If the customer changed their mind, follow the policy consistently.

Use returns as feedback. Track the reason codes: size, damage, late delivery, expectation mismatch, quality. A pattern is a product or listing problem, not a customer problem. Fix the listing, the supplier or the product. A handled complaint can produce a repeat customer; an ignored one produces a review you cannot delete.`,
        takeaways: [
          'Write a clear returns policy before you sell.',
          'State the window, condition, return delivery cost and refund time.',
          'Respond within one business day and give the customer a clear next step.',
          'Own supplier errors and recover from the supplier separately.',
          'Track return reasons and fix the product, listing or supplier.',
        ],
        transcript: `Video summary (not verbatim) - taysthetic explains a practical returns and refunds process for a drop-shipping store: set a clear policy, respond quickly, ask for the right evidence and handle supplier errors without blaming the customer. The lesson adapts it to MarketSpase with a written policy, a one-day response standard and return-reason tracking.`,
        quiz: [
          {
            q: 'When should you write the returns policy?',
            options: ['Before you sell', 'After the first complaint', 'Never'],
            answer: 0,
          },
          {
            q: 'What should the policy state?',
            options: ['Window, condition, return delivery cost and refund time', 'Only "no refunds"', 'The supplier’s phone number'],
            answer: 0,
          },
          {
            q: 'Who should own a supplier error?',
            options: ['You, then recover from the supplier', 'The customer', 'Nobody'],
            answer: 0,
          },
          {
            q: 'What should you do with return reasons?',
            options: ['Track them and fix the product, listing or supplier', 'Ignore them', 'Delete negative reviews'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Escrow, fees and supplier payouts',
        summary: 'Where the money sits, what gets deducted, and when a supplier can withdraw.',
        video: video('q7ypegQliMk', 'How Does Escrow.com Work?', 'Escrow_com', 88),
        body: `Escrow is the protection layer that makes a marketplace work. The customer pays, the platform holds the funds, the supplier fulfils, and the supplier is paid after the buyer-protection window. This protects the customer from a no-show and the supplier from a chargeback after delivery.

For partner-supplied products, the supplier payout is released after the product escrow window, currently seven days after fulfilment. Before release, the order must be fulfilled and the buyer-protection period must pass. If a refund or dispute is open, the release waits. The supplier sees the order, the supplier net amount and the release date in the order record.

Fees and margins come out before the supplier amount. MarketSpase adds its platform margin, the reseller earns the reseller margin and the supplier receives the supplier net price. Delivery may be charged separately and split by supplier group. New store orders use a platform fee policy, so the platform absorbs the Paystack fee variance and the quoted reseller margin is protected.

Your payout account must match your verified identity. A mismatch can block a withdrawal. Keep your KYC current, review the ledger weekly and download statements for your records. If an order is disputed, provide the tracking, delivery confirmation and customer communication. Evidence resolves disputes faster than opinion.

Escrow is not a penalty. It is the reason a customer will buy from a supplier they have never met. Explain it plainly and do not promise a payout date before the window has passed.`,
        takeaways: [
          'Escrow holds the customer’s payment until fulfilment and the protection window pass.',
          'Supplier payouts release after the product escrow window, currently seven days after fulfilment.',
          'Platform margin, reseller margin and delivery are accounted for before the supplier amount.',
          'The payout account must match the verified identity.',
          'Keep tracking and communication evidence for disputes.',
        ],
        transcript: `Video summary (not verbatim) - Escrow.com explains how a neutral escrow account holds funds until the agreed conditions are met. The lesson applies it to MarketSpase supplier orders: the customer pays, the platform holds the supplier amount, fulfilment and the seven-day buyer-protection window must pass, and then the supplier can withdraw. It also covers fees, margins, payout-account matching and dispute evidence.`,
        quiz: [
          {
            q: 'What does escrow protect?',
            options: ['The customer from a no-show and the supplier from an after-delivery chargeback', 'Only the platform', 'Only the courier'],
            answer: 0,
          },
          {
            q: 'When is a supplier payout released?',
            options: ['After fulfilment and the buyer-protection window', 'At checkout', 'Before the product ships'],
            answer: 0,
          },
          {
            q: 'What must match for a withdrawal?',
            options: ['The payout account and the verified identity', 'The supplier and the customer', 'The courier and the platform'],
            answer: 0,
          },
          {
            q: 'What evidence helps a dispute?',
            options: ['Tracking, delivery confirmation and customer communication', 'A screenshot of a competitor', 'A verbal promise'],
            answer: 0,
          },
        ],
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // 8. Elective: partner recruitment (kept, slimmed and reframed)
  // ---------------------------------------------------------------------------
  {
    key: 'partner-recruitment',
    legacyTitle: 'Recruiting Mastery 2026',
    title: 'Partner Recruitment (Elective)',
    tagline: 'Invite, onboard and support partners without pressure or spam.',
    description: `Recruitment is optional. If you choose to build a team, do it with content, a professional invitation, a structured 14-day onboarding and three-way calls that help rather than pressure. This elective keeps the useful team-building skills from the old recruiting course and removes the recruitment-first mindset. It does not change your rank.`,
    milestone: null,
    sortOrder: 7,
    lessons: [
      {
        title: 'Recruit with content, not spam',
        summary: 'Attract the right people with useful content and a clear invitation to a conversation.',
        video: video('tHK7s9gJ1Ho', 'How To Go VIRAL On Social Media', 'Frazer Brookes', 1525),
        body: `The best recruitment is attraction, not pursuit. When you share useful content about the products, the customer problems and the business model, the right people ask questions. The wrong people scroll past. That is a feature, not a failure.

Create content that filters. Show what a real partner does: product demonstrations, customer conversations, store setup, fulfilment, follow-up and the numbers. Show the work, not just the lifestyle. If someone is attracted by the work, they are more likely to stay.

Use a simple content mix: product education, customer proof, a behind-the-scenes look at your business and an occasional invitation to learn more. Do not make every post a recruitment pitch. The invitation should feel like the next step after value, not a trap.

When someone asks what you do, give a short, honest answer. Explain the product path, the storefront, the supplier option and the commission model. Say what it costs and what it does not promise. If they want more, book a specific time. Do not dump the whole compensation plan in a DM.

Recruitment is not the only path. A partner who only wants to sell products is a valid partner. Do not pressure a customer or a reseller into building a team. The business works when each person chooses the path that fits them.`,
        takeaways: [
          'Attraction beats pursuit: useful content filters the right people.',
          'Show the real work, not just the lifestyle.',
          'Use product education, proof, behind-the-scenes and occasional invitations.',
          'Explain the paths and costs honestly; do not dump the plan in a DM.',
          'Recruitment is optional; selling products is a valid path.',
        ],
        transcript: `Video summary (not verbatim) - Frazer Brookes explains how to use social media content to attract an audience and start conversations without spam. The lesson reframes it for MarketSpase: show the real work, filter for the right people, explain the product and partner paths honestly and never pressure a customer or reseller into recruiting.`,
        quiz: [
          {
            q: 'What is the best recruitment approach?',
            options: ['Attraction through useful content', 'Mass copy-paste DMs', 'Pressure'],
            answer: 0,
          },
          {
            q: 'What should your content show?',
            options: ['The real work: products, customers, setup and follow-up', 'Only luxury lifestyle', 'Fake income screenshots'],
            answer: 0,
          },
          {
            q: 'What should you explain when someone asks?',
            options: ['The paths, costs and honest limits', 'A guaranteed income', 'Only the rank names'],
            answer: 0,
          },
          {
            q: 'Is recruitment the only valid path?',
            options: ['No, selling products is also a valid path', 'Yes, everyone must recruit', 'Only suppliers can sell'],
            answer: 0,
          },
        ],
      },
      {
        title: 'The professional invitation',
        summary: 'Permission, curiosity and a specific time — invite without pressure.',
        video: video('AVuRVTHwook', 'The FUNDAMENTALS of Inviting', 'Eric Worre - Network Marketing Pro', 635),
        body: `An invitation is not a presentation. It is a short request for permission to share something at a specific time. The goal is a conversation, not a decision on the spot.

Use three ingredients. Permission: "I have something that might be useful for you; can I share it?" Curiosity: a specific problem or outcome, not a vague "opportunity." A specific time: "Would Tuesday at 7pm or Wednesday at noon work?" Do not say "whenever you're free"; that usually means never.

Keep it under 30 seconds. "I've been helping people sell products online without holding stock, and I thought of you because you mentioned you wanted a flexible side income. Would you be open to a 15-minute call on Tuesday to see if it fits?" That is clear, honest and easy to answer.

Do not dump information before they agree. Do not send the compensation plan, the product catalogue and five videos in the first message. If they say no, thank them and ask whether you can check in later. If they say yes, confirm the time and send one preparation link.

The invitation is not the close. Your job is to earn the next conversation. The presentation happens when they are ready, with context and permission.`,
        takeaways: [
          'An invitation asks permission for a conversation; it is not a presentation.',
          'Use permission, curiosity and a specific time.',
          'Keep the invitation under 30 seconds.',
          'Do not dump information before they agree.',
          'Accept no and confirm the next step when they say yes.',
        ],
        transcript: `Video summary (not verbatim) - Eric Worre explains the fundamentals of inviting: get permission, create curiosity and set a specific time instead of pitching on the spot. The lesson follows the same structure for MarketSpase, with an honest 30-second invitation and a clear boundary against dumping the compensation plan in the first message.`,
        quiz: [
          {
            q: 'What is an invitation?',
            options: ['A short request for permission to share at a specific time', 'A full presentation', 'A contract'],
            answer: 0,
          },
          {
            q: 'What are the three ingredients?',
            options: ['Permission, curiosity and a specific time', 'Price, pressure and panic', 'Product, plan and payout'],
            answer: 0,
          },
          {
            q: 'How long should the invitation be?',
            options: ['Under 30 seconds', 'At least 10 minutes', 'A 20-page document'],
            answer: 0,
          },
          {
            q: 'What should you do if they say no?',
            options: ['Thank them and ask about a later check-in', 'Argue until they agree', 'Send the plan anyway'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Onboard and duplicate your first partner',
        summary: 'The first 48 hours and 14 days that turn a new partner into a working partner.',
        video: video('yRRSbl7tt4s', 'How To Create Duplication In Network Marketing', 'Richard Matharoo', 480),
        body: `A new partner without onboarding becomes a dropout. The first 48 hours set the tone, and the first 14 days decide whether they build a habit.

In the first 48 hours: welcome them, confirm login, help them complete their profile and start KYC, tour Products, Prospects and Wallet, and agree on one goal. Ask why they joined and what they want to earn. Do not overwhelm them with every product and every document. Give them the next three actions only.

In the first 14 days: help them choose a path, set up a storefront or supplier listing, start a few real conversations and process the first order or listing. Co-present once, review the CRM together and check in daily for the first week, then twice a week. Give them a buddy and a weekly huddle.

Duplication comes from the same method, not secret knowledge. Share the checklist, the invitation framework and the follow-up cadence. Ask them to teach it back to you. If they can explain it simply, they can repeat it. If they cannot, the training was too broad.

Celebrate the first real action, not just the first sale. A partner who made ten conversations and got no order is still building the habit. Recognise the activity, coach the skill and keep the next step clear.`,
        takeaways: [
          'The first 48 hours and first 14 days decide whether a partner builds a habit.',
          'Give a new partner three next actions, not the whole catalogue.',
          'Co-present, review the CRM and check in daily, then twice a week.',
          'Duplicate the checklist and method, and ask them to teach it back.',
          'Celebrate the first real action, not only the first sale.',
        ],
        transcript: `Video summary (not verbatim) - Richard Matharoo explains how duplication works in network marketing: a simple, repeatable method, early support and a partner who can teach the same steps. The lesson turns it into a MarketSpase 14-day onboarding: profile and KYC, path selection, first conversations, first order or listing, co-presenting and a weekly check-in.`,
        quiz: [
          {
            q: 'What happens without onboarding?',
            options: ['The partner is more likely to drop out', 'The partner automatically ranks up', 'Nothing'],
            answer: 0,
          },
          {
            q: 'How many actions should a new partner get at first?',
            options: ['Three clear next actions', 'The entire catalogue', 'Fifty products'],
            answer: 0,
          },
          {
            q: 'How do you test duplication?',
            options: ['Ask the partner to teach the method back', 'Keep the method secret', 'Do everything for them'],
            answer: 0,
          },
          {
            q: 'What should you celebrate?',
            options: ['The first real action and the habit', 'Only the first sale', 'Only rank'],
            answer: 0,
          },
        ],
      },
      {
        title: 'Three-way calls that help, not pressure',
        summary: 'When to bring in a mentor, how to prepare and how to debrief without ambushing the prospect.',
        video: video('YEy3rzp8cew', '3-Way Calls', 'Brian Carruthers', 530),
        body: `A three-way call brings a mentor or experienced partner into a conversation to answer questions the first person cannot answer. It is a support tool, not a pressure tactic. The prospect must know who is calling and why.

Use a three-way call when the prospect has a specific question about the product, the business model or the process, and the first partner does not have the answer. Do not use it to gang up on someone or to create artificial urgency.

Prepare before the call. Share the prospect's situation, questions and stage with the mentor. Agree on who leads, who answers and who closes. The first partner should introduce the mentor, explain why they are there and hand over clearly. The mentor should ask questions, not launch into a pitch.

After the call, debrief with the prospect and with the mentor. Confirm the next step, the date and who owns it. If the prospect is not ready, thank them and leave the door open. If the mentor gave advice the first partner cannot repeat, turn it into training.

Never ambush a prospect with a surprise "expert" or a hidden closer. Transparency protects trust and makes the call useful.`,
        takeaways: [
          'A three-way call supports a prospect; it is not a pressure tactic.',
          'Use it when a specific question needs a mentor’s experience.',
          'Prepare the mentor with the prospect’s situation and questions.',
          'Introduce transparently, hand over clearly and let the mentor ask questions.',
          'Debrief, confirm the next step and turn the advice into training.',
        ],
        transcript: `Video summary (not verbatim) - Brian Carruthers explains how to use three-way calls to support a prospect with a mentor's experience. The lesson adds the ethical guardrails for MarketSpase: tell the prospect who is on the call, prepare the mentor, let the prospect ask questions, avoid surprise closers and debrief with a clear next step.`,
        quiz: [
          {
            q: 'What is a three-way call for?',
            options: ['Supporting a prospect with a mentor’s experience', 'Ambushing a prospect with a closer', 'Avoiding the prospect'],
            answer: 0,
          },
          {
            q: 'What should the prospect know?',
            options: ['Who is calling and why', 'Nothing', 'That it is a secret meeting'],
            answer: 0,
          },
          {
            q: 'What should the mentor do?',
            options: ['Ask questions and answer the specific concern', 'Launch into a pitch', 'Pressure the prospect'],
            answer: 0,
          },
          {
            q: 'What should happen after the call?',
            options: ['Debrief and confirm the next step', 'Disappear', 'Send a contract without explanation'],
            answer: 0,
          },
        ],
      },
    ],
  },
];
