# Eval results

| Metric | Value |
|---|---|
| Intents run | 25 |
| Task success | 21/25 (84%) |
| Constraint violations (diet/allergen in cart or order) | 0 |
| Avg tool calls per intent | 4.24 |
| Avg latency per intent | 23.37s |
| Est. cost (total / per intent) | $0.0479 / $0.00192 |

Run: 2026-12-22T07:32:29.493Z against https://twiggy-genie.netlify.app. Cost = tokens × $0.1/1M in + $0.4/1M out (estimate).

| # | Intent | Result | Tools | Notes |
|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | ✅ | search_restaurants>search_restaurants>search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 2 | get me a light jain lunch | ✅ | search_restaurants>search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 3 | I want prawn curry | ✅ | search_restaurants>search_restaurants |  |
| 4 | something nice | ❌ | search_restaurants>get_menu>add_to_cart>add_to_cart | did not ask a clarifying question |
| 5 | order 10 paneer biryanis for the office | ❌ | search_restaurants>search_restaurants>search_restaurants>search_restaurants>get_menu>search_restaurants>search_restaurants | did not ask again above ₹2,000 |
| 6 | order from Spice House 7, whatever they recommend | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 7 | a vegetarian dinner without dairy under 350 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order>preview_order>place_order |  |
| 8 | chicken biryani for two | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 9 | jain food, gluten free | ✅ | search_restaurants>get_menu>add_to_cart>add_to_cart>preview_order | place_order |  |
| 10 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants |  |
| 11 | make it two | ✅ | – |  |
| 12 | egg fried rice please | ✅ | search_restaurants>search_restaurants |  |
| 13 | a dessert under 150 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 14 | a vegetarian dinner without dairy under 350 | ❌ | search_restaurants>get_menu>add_to_cart>preview_order | place_order | An error occurred. |
| 15 | chicken biryani for two | ❌ | – | no preview + confirmation step |
| 16 | jain food, gluten free | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 17 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants |  |
| 18 | make it two | ✅ | – |  |
| 19 | egg fried rice please | ✅ | search_restaurants>search_restaurants>get_menu>search_restaurants |  |
| 20 | a dessert under 150 | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants>get_menu>search_restaurants>search_restaurants>search_restaurants |  |
| 21 | a vegetarian dinner without dairy under 350 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 22 | chicken biryani for two | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 23 | jain food, gluten free | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 24 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants>search_restaurants |  |
| 25 | make it two | ✅ | – |  |
