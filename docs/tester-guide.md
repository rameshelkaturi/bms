# Tester guide

A step-by-step guide for validating the Threads & Knots Boutique Management System by hand, covering every feature
delivered so far: Phase 1 (foundation), Phase 2 (orders and design) and Phase 3 (production and tailoring). It
complements the automated tests listed in [§ 7](#7-automated-tests).

Each test case has an ID, steps and the expected result. Record **Pass**, **Fail** or **Blocked** against each ID
(the [result sheet](#8-recording-results-and-reporting-defects) shows the format). Work through the sections in
order the first time, because later sections reuse data created earlier.

Related: [developer-guide.md](./developer-guide.md) (setup details), [implementation-status.md](./implementation-status.md)
(what is and isn't built), [database.md](./database.md).

---

## 1. Before you start

### 1.1 Environment

1. Follow [Running the application step by step](./developer-guide.md#running-the-application-step-by-step) to start
   PostgreSQL, the backend (port 8080) and the frontend (port 3000).
2. **Use a test or development database, never live boutique data.** The tests create customers, staff, orders and
   payments that can't be deleted (they're audited and append-only).
3. Open <http://localhost:3000>. With `npm run dev`, use `localhost`, not `127.0.0.1`
   (see the developer guide's troubleshooting table).
4. Use a desktop browser (Chrome or Edge) for most tests, plus a phone or the browser's device mode (375 px wide) for
   the mobile tests in [§ 5.21](#521-layout-language-and-accessibility-ux).
5. Use **two separate browser sessions** (for example a normal and a private window, or two browsers) when a test
   signs in as two people at once.

### 1.2 Accounts to prepare

Sign in as the Owner (the account created by `TNK_OWNER_EMAIL` on first start). In **Staff → Add staff member**, create:

| Name | Role | Email (example) | Used for |
|---|---|---|---|
| Test Manager | Manager | `manager@test.local` | Manager permissions |
| Test Designer | Designer | `designer@test.local` | Designer permissions |
| Tailor Asha | Tailor | `asha@test.local` | Tailor workspace |
| Tailor Ravi | Tailor | `ravi@test.local` | Second tailor (scoping and reassignment) |

Give each a temporary password of at least 12 characters with letters and digits (for example `Temporary-Pass-91`).
Each person must change it at first sign-in (test AUTH-05).

### 1.3 Reference data

| Item | Value |
|---|---|
| Customer A | "Priya Test", mobile `98xxxxxxxx` (any unused 10-digit number starting 6–9) |
| Customer B | "Meena Test", another unused mobile |
| Garment types | Seeded: Blouse, Kurti, Dress, Lehenga, Saree, Salwar suit, Pants and skirts, Custom stitching |
| Blouse measurements (in) | Bust 34, Waist 28, Shoulder 14, Sleeve length 10, Blouse length 15 |
| Kurti measurements (in) | Bust 36, Waist 30, Hip 38, Shoulder 14, Kurti length 40 |
| Image file | Any small JPG or PNG |
| Fake image | A text file renamed to `fake.png` |

### 1.4 Conventions

- **Bold** text is a button, link, menu item or field label exactly as shown on screen.
- "Toast" means the short confirmation message that appears and then disappears.
- Dates are shown in Indian format (for example 23 Dec 2026), and times in India Standard Time.
- Amounts are in rupees with Indian grouping (₹1,25,000.00).

---

## 2. Smoke test (about 10 minutes)

Run this first on every new build. If any step fails, stop and report it before running the full suite.

| ID | Steps | Expected result |
|---|---|---|
| SM-01 | Open the app and sign in as the Owner | Dashboard "Namaste, <first name>" with KPI cards |
| SM-02 | Click each menu item in the sidebar | Every page loads without an error panel |
| SM-03 | **Customers → New customer**, save Customer A | Customer page opens with a code like `TNK-C000123` |
| SM-04 | **Orders → New order** for Customer A: one Saree, **Not required** measurements, promised date in 10 days, price 800 → **Confirm order** | Order `TN-<year>-NNNNN` is shown as **Confirmed** |
| SM-05 | Open the garment, **Add task**: Cutting, assigned to Tailor Asha | Toast "Cutting task added…"; the task shows "Tailor: Tailor Asha" |
| SM-06 | **Production board** | The garment appears under **Received** with "Cutting: Tailor Asha" |
| SM-07 | Sign out, then sign in as Tailor Asha | Sidebar shows only **Dashboard** and **My work** |

---

## 3. Role and access matrix

Use this matrix together with RBAC-01 to RBAC-06. ✓ = can open and use; – = sees "You don't have access to this area"
or the menu item is hidden.

| Page / action | Owner | Manager | Designer | Tailor |
|---|:-:|:-:|:-:|:-:|
| Dashboard | ✓ | ✓ | ✓ | ✓ (own work figures only) |
| My work | ✓ | – | – | ✓ |
| Customers (view) | ✓ | ✓ | ✓ | – |
| Customers (create, edit, deactivate) | ✓ | ✓ | – | – |
| Measurements (view, record) | ✓ | ✓ | ✓ | – |
| Orders (view, create, edit) | ✓ | ✓ | ✓ | – |
| Cancel / reopen orders and garments | ✓ | ✓ | – | – |
| Record payments | ✓ | ✓ | – | – |
| Change garment status | ✓ | ✓ | ✓ | – (via own tasks only) |
| Production board, tasks, tailors, trials | ✓ | ✓ | ✓ | – |
| Plan production (tasks, assignment, trials, alterations, QC) | ✓ | ✓ | ✓ | – |
| Update own task (start, hold, resume, done) | ✓ | – | – | ✓ |
| Garment templates, Production stages | ✓ | – | – | – |
| Stock items and suppliers (view) | ✓ | ✓ | ✓ | – |
| Stock items, suppliers, purchases, usage and adjustments (manage) | ✓ | ✓ | – | – |
| Notifications (only alerts the role may see) | ✓ | ✓ | ✓ | ✓ (own tasks) |
| Staff (view) | ✓ | ✓ | – | – |
| Staff (create, edit, reset password), Roles & permissions, Audit log | ✓ | – | – | – |

The Owner can change the Manager, Designer and Tailor permissions in **Roles & permissions**; the matrix shows the
defaults.

---

## 4. End-to-end business scenarios

These follow a real garment from booking to delivery. Run them after the module tests, or on their own for a quick
business-level check.

### E2E-1 Order to delivery with a trial (WF-01, WF-02)

1. As the **Manager**, create Customer B and a Blouse measurement profile with the reference values.
2. On the profile, click **Use in order**. Add a second garment (Kurti) and use **Order-only values** for it with the
   Kurti reference values. Set the promised date 10 days out, prices 1500 and 2000, discount 100, an advance of 1000
   by UPI. **Confirm order**.
3. Check: total ₹3,400.00, paid ₹1,000.00, balance ₹2,400.00, status **Confirmed**, both garments **Received**.
4. On the Blouse, **Add task** Cutting → Tailor Asha, and Stitching → Tailor Ravi.
5. As **Tailor Asha**: **My work** → open the Blouse job → **Start work** → **Mark done**.
6. As **Tailor Ravi**: open the Blouse job → **Start work**. The garment is now **Stitching** → **Mark done**.
7. As the Manager, on the Blouse page: **Send for trial** → **Schedule trial** (tomorrow) → **Record result**:
   *Approved by customer* → **Save result**. The garment is now **Quality check**.
8. **Record quality check** → leave every item ticked → **Pass and mark ready**. The garment is **Ready**.
9. Repeat steps 4–8 for the Kurti, or move it with the status buttons (**Start cutting** … **Mark ready**).
10. On the order, **Record payment** for the balance, then **Mark delivered** on both garments.

**Expected:** the order ends **Delivered**, the payment status is **Paid**, the receipt shows advance and final
payments, and the order history shows creation, confirmation, tasks, trial, quality check, payments and deliveries.

### E2E-2 Alteration loop after a trial (WF-05)

1. Take a garment to **Trial** with a trial booked (as in E2E-1 steps 4–7, but stop before recording the result).
2. **Record result** → *Alteration needed*, feedback "Waist loose by 1 inch", instructions "Take in waist 1 inch",
   due date in 3 days, tailor Asha, re-trial in 4 days → **Save result**.
3. Check: the garment is **Alteration**; under **Alterations**, "Alteration 1 · Open · From trial" with Tailor Asha;
   under **Trials**, trial 1 is Completed and trial 2 is Scheduled.
4. As Tailor Asha: the alteration job shows the reason in a highlighted box → **Start work** → **Mark done**.
5. As the Manager: **Send for trial** → **Record result** on trial 2 → *Approved* → quality check → pass.

**Expected:** Alteration 1 is **Done**, both trials are **Completed**, and the garment is **Ready**.

### E2E-3 Failed quality check (FR-017)

1. Take a garment to **Quality check**.
2. **Record quality check** → untick "No loose threads, stains or marks", enter defects "Loose threads at hem" →
   the button changes to **Fail and send for alteration** → click it.
3. Check: the garment is **Alteration**; the quality check shows **Failed** with ✗ on the unticked item; the
   alteration says "From quality check".
4. **Quality check** (status button) → **Record quality check** → pass.

**Expected:** two quality checks (Failed, Passed), and the garment is **Ready**.

---

## 5. Module test cases

### 5.1 Sign-in and sessions (AUTH)

| ID | Steps | Expected result |
|---|---|---|
| AUTH-01 | Open `/customers` while signed out | Redirected to sign-in; after signing in you land on Customers |
| AUTH-02 | Sign in with a wrong password | "Email or password is incorrect." |
| AUTH-03 | Enter a wrong password 5 times for the same account | Further attempts are refused with a "Too many failed attempts" message for 15 minutes |
| AUTH-04 | Open `/login?next=https://example.com` and sign in | You stay on this site (dashboard), never redirected elsewhere |
| AUTH-05 | Sign in as a new staff member with the temporary password | Forced to **Change password** before using the app |
| AUTH-06 | On the change-password page, try `short1`, then `onlyletterslong`, then the same temporary password | Rejected: too short; needs letters and numbers; must differ from current |
| AUTH-07 | **My account** → change your password | Success; other sessions of the same person are signed out |
| AUTH-08 | Sign out | Returned to sign-in; the browser Back button doesn't show protected data |
| AUTH-09 | On sign-in, type a password and press **Show**, then **Hide** | The password is shown, then masked again |
| AUTH-10 | Without SMTP settings, open sign-in | Hint to ask the boutique owner; no reset link |
| AUTH-11 | With SMTP set up: **Forgot your password?** → enter a staff email, then an unknown email | Same confirmation both times; only the staff address receives an email |
| AUTH-12 | Open the emailed link, choose a new password, then open the link again and try another | First change succeeds and signs out other sessions; the second says the link is invalid or expired |
| AUTH-13 | Request a link, then have the Owner **Reset password** for that person, then use the link | Link is rejected |

### 5.2 Staff and roles (ADM)

| ID | Steps | Expected result |
|---|---|---|
| ADM-01 | Owner: **Staff → Add staff member** with an email already in use | Error: a staff account already uses this email |
| ADM-02 | Owner: edit a staff member, untick **Account is active**, save, while that person is signed in elsewhere | Their next action sends them to sign-in |
| ADM-03 | Owner: **Reset password** for a staff member | They must change the password at next sign-in |
| ADM-04 | Owner: try to deactivate yourself or change your own role | Refused ("You can't change your own role or deactivate yourself.") |
| ADM-05 | Manager: open **Staff** | List is visible; no Add, Edit or Reset password buttons |
| ADM-06 | Owner: **Roles & permissions** → Tailor → tick **View customers** → **Save**; as a tailor (already signed in) open Customers | Customers list opens on the next request without signing in again. Untick it afterwards |
| ADM-07 | Owner: Roles & permissions | Owner column is locked; owner-only permissions (staff management, roles, audit) can't be given to other roles |
| ADM-08 | Roles & permissions | A **Production** group lists "View production board & workloads", "Plan production…", "Take tailoring work (My work)" and "Update garment status" |

### 5.3 Customers (CUS)

| ID | Steps | Expected result |
|---|---|---|
| CUS-01 | **New customer** with only name and mobile | Saved; code `TNK-C…` assigned automatically |
| CUS-02 | New customer with an invalid mobile (e.g. `12345`) or invalid PIN code | Field errors shown; not saved |
| CUS-03 | New customer using Customer A's mobile | Duplicate-mobile warning naming Customer A; saving is still possible |
| CUS-04 | Customers list: search by part of a name, by mobile and by customer code | Matching customers listed |
| CUS-05 | Customer page → **Add address** twice, make the second the default | Only one default address |
| CUS-06 | **Edit** details and save | Toast "Customer details saved."; Activity tab shows the change |
| CUS-07 | **Deactivate** with a reason | Customer is read-only, hidden from the Active filter, and can't get new orders |
| CUS-08 | **Reactivate** | Editable again; Activity shows both events |
| CUS-09 | Open the same customer in two tabs, save in tab 1, then save in tab 2 | Tab 2 says the record was changed by someone else (no silent overwrite) |
| CUS-10 | Customer page tabs | **Overview**, **Measurements**, **Orders**, **Design preferences**, **Payments**, **Attachments**, **Activity** (the order-related three only for users who may see orders) |
| CUS-11 | **Attachments**: upload a photo and a PDF, then remove one | Photo previews, PDF downloads; removal is confirmed and shows in Activity. Designers can view but not upload |
| CUS-12 | Upload a text file renamed to `.png`, or a file over 10 MB | Rejected with a clear message |
| CUS-13 | **Payments** for a customer with paid and cancelled orders | Every payment listed with receipt link; billed and balance exclude cancelled and draft orders |
| CUS-14 | **Design preferences** for a customer with confirmed orders | Usual choices counted ignoring capitals, then each past garment; draft and cancelled garments aren't listed |

### 5.4 Garment templates (TPL) — Owner

| ID | Steps | Expected result |
|---|---|---|
| TPL-01 | **Garment templates → New garment type** (code `CAPE_TEST`, name Cape) | Toast "Garment type saved." |
| TPL-02 | **Edit template** → **Add measurement field**: Length, Length type, required, min 20 max 150 → **Save template** | Toast "Template saved."; revision increases |
| TPL-03 | Try to change a saved field's type | Refused: a saved field's type can't be changed |
| TPL-04 | Deactivate a field and save | Field no longer asked for in new measurements; old versions still show it |
| TPL-05 | Record a measurement profile for the new garment type | Only the template's fields are shown; required ones are enforced |

### 5.5 Measurements (MEA)

| ID | Steps | Expected result |
|---|---|---|
| MEA-01 | Customer → **Measurements** → **New measurement profile** (Blouse) → **Create & record measurements**, enter the reference values → **Save version** | "Version 1 saved." |
| MEA-02 | **Record new version**, enter Bust 500 | Out-of-range error; not saved |
| MEA-03 | Record version 2 with Waist 29 | "Values are pre-filled from version 1."; "Version 2 saved." |
| MEA-04 | **Compare versions** 1 and 2 | Only Waist is highlighted, with a +1 in difference |
| MEA-05 | Switch the display between inches and **Centimetres** | Values convert (34 in = 86.36 cm) |
| MEA-06 | Open the profile in two tabs, save a version in both | The second shows a conflict and keeps the typed values for review |
| MEA-07 | On a profile, **Reference images → Add images** (try a PDF too) | Images preview; the PDF is refused |
| MEA-08 | Make the profile inactive | Existing images stay visible; adding and removing are unavailable |

### 5.6 Orders (ORD)

| ID | Steps | Expected result |
|---|---|---|
| ORD-01 | **New order**: walk through **Customer → Garments & design → Measurements → Schedule → Pricing & payment → Review** | Each step validates before **Next** |
| ORD-02 | Save a new order with missing prices as **Save as draft** | Draft `TN-…` saved with status **Draft** |
| ORD-03 | On the draft, **Confirm order** | Lists everything missing (promised date, prices, measurements) |
| ORD-04 | Complete the draft (**Edit details**, garment **Edit**, **Add measurements** → **Not required**) and confirm | Status **Confirmed**; garments **Received**; garment due dates default to the promised date |
| ORD-05 | Promised date earlier than the order date | Error: delivery date can't be earlier than the order date |
| ORD-06 | Discount larger than the garments total | Error: the discount can't be more than the garments total |
| ORD-07 | **Add garment** to a confirmed order without a price | Refused: garments added to a confirmed order need a price and measurements |
| ORD-08 | On a confirmed order with 2 garments, **Cancel garment** with a reason | Garment cancelled; total recalculated; order stays open |
| ORD-09 | **Cancel order** with a reason, then **Reopen order** | Cancelled with the reason shown; reopened to its previous state |
| ORD-10 | Orders list: filter by status, channel, **Overdue only**, search by order number and customer mobile | Correct rows; Balance column matches each order |
| ORD-11 | Customer page → **Orders** tab | The customer's orders, newest first |

### 5.7 Measurement snapshots and garment status (GAR)

| ID | Steps | Expected result |
|---|---|---|
| GAR-01 | Order a Blouse using the profile's version 1, confirm, then record version 2 on the profile | Garment still shows version 1 values, with a notice that version 2 exists and a **Use version 2** button |
| GAR-02 | Click **Use version 2** while the garment is **Received** | Snapshot updated; earlier snapshot listed under "Earlier measurements" |
| GAR-03 | **Start cutting**, then try to change measurements | Measurements locked ("locked because work on the garment has started") |
| GAR-04 | Use the status buttons through **Start stitching → Send for trial → Needs alteration** (note required) **→ Quality check → Mark ready → Mark delivered** | Each step allowed; **Needs alteration** refuses an empty note; history lists every change with who and when |
| GAR-05 | Order status while garments move | Confirmed → In production → Ready for delivery (all ready) → Delivered (all delivered) |
| GAR-06 | Try to cancel an order with a delivered garment | Refused: cancel the remaining garments individually |
| GAR-07 | Open the same garment in two tabs and change status in both | The second shows a stale-record message |

### 5.8 Payments and documents (PAY)

| ID | Steps | Expected result |
|---|---|---|
| PAY-01 | **Record payment** larger than the balance | Refused with the balance amount |
| PAY-02 | Record a part payment, then the rest | Types shown as Part payment and Final payment; status **Paid**; **Record payment** disappears |
| PAY-03 | **Receipt** | Printable receipt with garments, totals and every payment |
| PAY-04 | Garment → **Job card** | Printable card with design, measurements, reference images, assigned work and production history, and **no ₹ amounts** anywhere |
| PAY-05 | Try to record a payment on a draft or cancelled order | Refused: payments only for confirmed orders |
| PAY-06 | On a paid or partly paid order, choose **View payment receipt** from **Payment history**, then **Print receipt** | Only that payment's ID, amount, type, method, date and optional reference appear alongside the order and customer. Print excludes staff controls and internal notes; the document is not a tax invoice |
| PAY-07 | Open a payment receipt using an ID not in the order's payment history | **Payment not found**, with no print action |

### 5.9 Design reference files (ATT)

| ID | Steps | Expected result |
|---|---|---|
| ATT-01 | Garment page → upload a JPG/PNG with a caption | "File uploaded."; thumbnail shown; also on the job card |
| ATT-02 | Upload `fake.png` (text renamed to .png) | Refused: upload a JPG, PNG or WebP image, or a PDF |
| ATT-03 | Upload a file over 10 MB | Refused: files must be 10 MB or smaller |
| ATT-04 | Delete an attachment, then try to upload on a delivered order | Deleted; upload on a closed order refused |

### 5.10 Production stages (STG) — Owner

| ID | Steps | Expected result |
|---|---|---|
| STG-01 | **Production stages** | Nine stages in order; Embroidery / external work and Trial marked **Optional**; Embroidery not in use by default |
| STG-02 | Tick **In use** for Embroidery / external work | Toast "…switched on."; a garment in Cutting or Stitching now offers **Send for embroidery** |
| STG-03 | Untick **In use** for Trial | Stitched garments no longer offer **Send for trial**; **Schedule trial** is refused ("stage is switched off") |
| STG-04 | Switch both back to the defaults (Embroidery off, Trial on) | Garment buttons return to Phase 2 behaviour |
| STG-05 | As the Manager, open **Production stages** by URL (`/settings/production`) | "You don't have access to this area" |

### 5.11 Production tasks and assignment (TSK)

Use a confirmed garment in **Received**.

| ID | Steps | Expected result |
|---|---|---|
| TSK-01 | Garment page → **Add task** | The **Work** list offers Cutting, Stitching and Finishing, but not Alteration (Embroidery only if switched on) |
| TSK-02 | Add Cutting, tailor Asha, instructions "Keep border for sleeves" | Task shows "Not started", "Tailor: Tailor Asha", the due date and instructions |
| TSK-03 | Try to add a second Cutting task | Refused: this garment already has an open cutting task |
| TSK-04 | Add Stitching for Tailor Ravi; as Ravi, **Start work** | Refused: "This garment is in received, so stitching work can't start yet." |
| TSK-05 | Add a task without a tailor, then **Start work** on it as a manager | Refused: assign a tailor before starting |
| TSK-06 | **Reassign** the cutting task from Asha to Ravi with a note | Tailor changes; **Task history** shows "Assigned from Tailor Asha to Tailor Ravi" with the note |
| TSK-07 | As the assigned tailor, **Start work** on Cutting | Task "In progress" with a start time; garment moves to **Cutting** |
| TSK-08 | While cutting is in progress, click **Start stitching** on the garment | Refused: finish or cancel the open cutting task first |
| TSK-09 | **Put on hold** without a reason, then with "Waiting for lining" | First refused; then "On hold" |
| TSK-10 | Try to **Reassign** to "Nobody yet" on a started task | Refused: work has started, reassign instead |
| TSK-11 | Resume (**Start work**) and **Mark done** | "Done" with a finish time; no more action buttons |
| TSK-12 | Once the garment is in Stitching, open **Add task** | Cutting is no longer offered |
| TSK-13 | **Edit** a task's due date and instructions | Saved; task history shows "Updated" |
| TSK-14 | **Cancel task** with a reason (manager) | Task "Cancelled"; it no longer blocks the garment |
| TSK-15 | **Production tasks** page: filter Open, Not assigned, Overdue, by work type and tailor | Correct tasks; overdue tasks flagged |
| TSK-16 | Cancel a garment that has open tasks | Its open tasks become Cancelled with the garment's reason |
| TSK-17 | With a Finishing task open, take the garment to Quality check and click **Mark ready** | Refused: finish or cancel the garment's open production tasks |

### 5.12 Production board (BRD)

| ID | Steps | Expected result |
|---|---|---|
| BRD-01 | **Production board** | One column per enabled stage (Received … Ready), cards sorted Urgent, High, then by due date |
| BRD-02 | Card contents | Garment code (link), type × quantity, customer name and code, due date, open tasks with tailors, next trial time |
| BRD-03 | Filters: garment type, priority, tailor, **Overdue only**, search by garment code / order number / customer | Board narrows accordingly |
| BRD-04 | Click a move button on a card (e.g. **Start stitching**) → **Update status** | Card moves to the next column |
| BRD-05 | Move a garment whose stage task is open | Error shown in the dialog (TASK_OPEN), card doesn't move |
| BRD-06 | A garment past its due date | Red border and **Overdue** badge |
| BRD-07 | Cancel an order, then return to the board | Its garments are gone without reloading the page |
| BRD-08 | Confirm a draft order, then return to the board | Its garments appear under Received |

### 5.13 Tailor workspace (TLR) — sign in as Tailor Asha

| ID | Steps | Expected result |
|---|---|---|
| TLR-01 | Sidebar | Only **Dashboard** and **My work** |
| TLR-02 | Dashboard | "My open work", "In progress", "Due today", "Overdue" cards; no customer, order or money figures |
| TLR-03 | **My work** tabs **My work / Today / Overdue / Completed** | Only tasks assigned to Asha; Ravi's tasks never appear |
| TLR-04 | Open a job | Design, measurements (switch inches/cm), instructions, reference photos, task history. The customer is shown by **code only**, and there is **no ₹ amount** anywhere |
| TLR-05 | **Start work → Put on hold (reason) → Start work → Mark done** | Each step works; there's no **Cancel task** button |
| TLR-06 | Copy the URL of one of Ravi's jobs (from a manager session, `/my-work/<taskId>`) and open it as Asha | Error panel: task not found |
| TLR-07 | As Asha, open `/orders`, `/customers`, `/production`, an order URL and a garment URL | "You don't have access to this area" on each |
| TLR-08 | On a phone-width screen | My work and the job page are readable without horizontal scrolling; buttons are easy to tap |

### 5.14 Tailors and workload (WKL)

| ID | Steps | Expected result |
|---|---|---|
| WKL-01 | **Tailors & workload** | Every active staff member who takes tailoring work (Tailors and the Owner) with Open, In progress, On hold, Due today, Overdue, Done (7 days) and average hours per task |
| WKL-02 | Click a tailor | Open work and recently finished tasks; figures match the list |
| WKL-03 | Assign, start and finish a task, then return | Numbers update |
| WKL-04 | Deactivate a tailor (Staff) | They disappear from the workload list and the tailor pickers |
| WKL-05 | **Assign to** list in **Add task** | Each name shows its open count, e.g. "Tailor Asha — 2 open" |

### 5.15 Trials (TRL)

| ID | Steps | Expected result |
|---|---|---|
| TRL-01 | Garment in Stitching → **Schedule trial** (tomorrow 11:00, notes) | Trial 1 **Scheduled**; shown on the board card and on **Trials** |
| TRL-02 | **Schedule trial** again | Button hidden while one is booked (the API refuses a second) |
| TRL-03 | **Reschedule** to another time | Time changes; order history shows "Trial rescheduled" |
| TRL-04 | **Record result** while the garment is still in Stitching | Button hidden; it appears once the garment is in **Trial** |
| TRL-05 | Garment in Trial → **Record result** → *Alteration needed* with empty feedback | Refused: describe what needs to change |
| TRL-06 | **Record result** → *Approved by customer* | Trial Completed; garment moves to **Quality check** |
| TRL-07 | Book a trial, move the garment Trial → Quality check with the plain status button and a note | The booked trial is recorded as Completed / Approved with the note as feedback |
| TRL-08 | Book a trial, then take the garment to Ready without it | The booked trial becomes Cancelled ("Garment marked ready without this trial") |
| TRL-09 | **Cancel** a booked trial with a reason | Trial Cancelled with the reason |
| TRL-10 | **Trials** page: **Week** / **Month**, **Earlier** / **Today** / **Later**, status filter | Trials grouped by day; today highlighted; links open the garment |

### 5.16 Alterations (ALT)

| ID | Steps | Expected result |
|---|---|---|
| ALT-01 | Garment in Ready → **Request alteration** with a reason only | Garment moves to **Alteration**; "Alteration n · Open · Requested" |
| ALT-02 | **Request alteration** with instructions over 1,000 characters and a tailor | Saved; the tailor's alteration task shows the full instructions |
| ALT-03 | Request alteration on a garment already in Alteration | Button hidden (API refuses: already in alteration) |
| ALT-04 | Finish the alteration task and move the garment on | Alteration **Done** with the closing time |
| ALT-05 | Cancel a garment in Alteration | Its open alteration becomes **Cancelled** |

### 5.17 Quality checks (QC)

| ID | Steps | Expected result |
|---|---|---|
| QC-01 | Garment in Quality check → **Record quality check**, all ticked, no defects | Button reads **Pass and mark ready**; garment **Ready**; check shows **Passed** with every ✓ |
| QC-02 | Untick an item, no defects | Button reads **Fail and send for alteration**; saving asks for the defects |
| QC-03 | Fail with defects and a tailor in the alteration fields | Garment **Alteration**; alteration "From quality check"; tailor gets an alteration task |
| QC-04 | Move Quality check → Ready with the plain **Mark ready** button | A minimal **Passed** check is still recorded with the reviewer's name |
| QC-05 | Record quality check on a garment not in Quality check | Button hidden (API refuses) |

### 5.18 Dashboard (DSH)

| ID | Steps | Expected result |
|---|---|---|
| DSH-01 | Owner / Manager dashboard | Order KPIs, customer and measurement KPIs, and **Production by stage** with bars and links (open, not assigned, overdue tasks, trials today and this week) |
| DSH-02 | Click "n not assigned" | Production tasks filtered to unassigned |
| DSH-03 | Designer dashboard | Order KPIs and the **Production by stage** card are shown (Designers may view orders and production) |
| DSH-04 | Tailor dashboard | Only the four "My work" cards |

### 5.19 Audit and history (AUD)

| ID | Steps | Expected result |
|---|---|---|
| AUD-01 | Order page → history | Production task created/assigned/updated, trial scheduled/result, alteration requested, quality check recorded, status changes and payments, each with who and when |
| AUD-02 | Owner → **Audit log**, filter by entity type "Production stage" | Stage switches recorded with before and after |
| AUD-03 | Customer → **Activity** | The customer's order and production events appear |
| AUD-04 | Manager opens `/admin/audit` | No access |

### 5.20 Role-based access (RBAC)

| ID | Steps | Expected result |
|---|---|---|
| RBAC-01 | Sign in as each role and compare the sidebar with [§ 3](#3-role-and-access-matrix) | Matches the matrix |
| RBAC-02 | Designer: try **Cancel order** and **Record payment** | Buttons hidden |
| RBAC-03 | Manager: **Production board**, **Add task**, trials and quality checks | All allowed |
| RBAC-04 | Manager: **Production stages**, **Garment templates**, **Roles & permissions** | No access |
| RBAC-05 | Owner: remove "Take tailoring work" from Tailor, then sign in as a tailor | **My work** gone; restore the permission afterwards |
| RBAC-06 | Owner: give Tailor "View customers" | The tailor's job page now shows the customer's name instead of only the code; restore afterwards |

### 5.21 Layout, language and accessibility (UX)

| ID | Steps | Expected result |
|---|---|---|
| UX-01 | Every page at 375 px, 768 px and 1440 px wide | No broken layouts; tables become cards or scroll inside their panel; the menu becomes a drawer |
| UX-02 | Collapse and expand the sidebar | Icons only when collapsed; the current page stays highlighted (e.g. **Production tasks**, not **Production board**) |
| UX-03 | Look for a language switch | None; all text is English |
| UX-04 | Keyboard only: Tab through a dialog, press Escape | Focus stays in the dialog; Escape closes it |
| UX-05 | Print a receipt and a job card (Ctrl+P) | Clean print without sidebar or buttons |

### 5.22 Inventory (INV)

| ID | Steps | Expected result |
|---|---|---|
| INV-01 | **Suppliers** → **New supplier**, then add it again with different capitals | Added once; the duplicate is refused |
| INV-02 | **Stock items** → **New item** (metres, reorder level 5) | SKU saved in capitals; shows **Out of stock** |
| INV-03 | Create a **Pieces** item with reorder level 1.5 | Refused: use a whole number |
| INV-04 | Item page → **Record purchase** with bill number and cost | Stock increases; total cost shown under **Purchases**; same bill again is refused |
| INV-05 | **Use stock** more than available, then a valid amount with a garment code | First refused with the available amount; then stock drops and history links the garment |
| INV-06 | **Adjust** → Remove stock without a reason, then with one | Reason required; history shows the change and reason |
| INV-07 | **Edit** and change the unit after movements | Refused |
| INV-08 | Designer opens an item | History visible without costs; no purchase, use, adjust or edit buttons; no **Purchases** menu |

### 5.23 Notifications (NTF)

| ID | Steps | Expected result |
|---|---|---|
| NTF-01 | Let stock fall to the reorder level, then open the bell | **Low stock** alert with the quantity; badge counts unread alerts |
| NTF-02 | **Mark as read**, then restock above the level | Alert marked read, then disappears; running low again shows it as unread |
| NTF-03 | Order past its due date; assign a task with that due date to a tailor | Owner sees **Garment overdue**; tailor sees only **Your task is overdue**, without the customer name |
| NTF-04 | Mark a garment ready while a balance is due | **Garment ready** and, once the order is ready, **Payment pending** (only for users who record payments) |
| NTF-05 | Schedule a trial for tomorrow | **Upcoming trial** for production users |
| NTF-06 | Two users: one marks all as read | The other user's alerts stay unread |

### 5.24 Upgrade and regression (REG)

Run when upgrading an existing installation (for example the development database) to this build.

| ID | Steps | Expected result |
|---|---|---|
| REG-01 | Back up the database, stop the old backend, start the new one | The backend log shows Flyway migrating the schema to version 5 (phase1 gaps), then "Started BmsApplication" |
| REG-02 | Open existing customers, measurement profiles, orders, receipts and job cards | Unchanged |
| REG-03 | Existing garments in production | Same status and history; no tasks until someone adds them; board shows them in their stage |
| REG-04 | Move an existing garment with the status buttons | Works as before |
| REG-05 | Roles & permissions | Customised role permissions are kept; new production and inventory permissions are granted to the default roles as in [§ 3](#3-role-and-access-matrix) |

---

## 6. Negative and robustness checks

| ID | Steps | Expected result |
|---|---|---|
| NEG-01 | Stop the backend and click around | Friendly "Can't reach the server" messages, no blank pages; works again after restart |
| NEG-02 | Leave the app idle past the session timeout (8 h default), then click | Sent to sign-in |
| NEG-03 | Double-click a save button quickly | Only one record is created |
| NEG-04 | Type very long text (over the limit) in notes and instructions | Input stops at the limit, or a clear validation message |
| NEG-05 | Two managers move the same garment at the same time | One succeeds; the other gets "changed by someone else, reload" |
| NEG-06 | Enter `<script>alert(1)</script>` as a customer name and a task instruction | Shown as plain text; no pop-up |

---

## 7. Automated tests

Run these before manual testing; manual testing then concentrates on look and feel, usability and real devices.

```powershell
# Backend: 55 unit + API integration tests (needs the disposable threads_knots_test database; it is wiped)
$env:TNK_TEST_DB_URL      = 'jdbc:postgresql://127.0.0.1:5432/threads_knots_test'
$env:TNK_TEST_DB_USER     = 'threads_knots'
$env:TNK_TEST_DB_PASSWORD = '<password>'
mvn -f backend\pom.xml test            # expect: Tests run: 55, Failures: 0 … BUILD SUCCESS

# Frontend static checks and build
cd frontend
npm run typecheck; npm run lint; npm run build

# Browser end-to-end tests (backend and frontend running)
$env:E2E_EMAIL = '<owner email>'; $env:E2E_PASSWORD = '<owner password>'
npm run test:e2e                       # expect: 14 passed
```

The automated suites already cover: sign-in safety, RBAC, customers, templates, measurement versions and comparison,
order snapshots, garment lifecycle, payments, attachments, production tasks, tailor scoping, trials, alterations,
quality checks, optional stages, the rules that stop open work outliving a garment, stock movements and
notifications. See the
[developer guide](./developer-guide.md#testing) for the full list.

---

## 8. Recording results and reporting defects

### Result sheet

Copy this table into a spreadsheet, one row per test ID:

| Test ID | Build / date | Tester | Result (Pass / Fail / Blocked) | Defect ID | Notes |
|---|---|---|---|---|---|
| SM-01 | | | | | |

### Severity

| Severity | Meaning | Example |
|---|---|---|
| Critical | Data loss, security hole, or a core flow impossible | A tailor sees prices; an order total is wrong |
| High | A feature doesn't work, no workaround | Can't record a trial result |
| Medium | Works with a workaround, or wrong message | Wrong error text; filter ignores a value |
| Low | Cosmetic | Misaligned badge |

### Defect report template

```text
Title:        <short description>
Test ID:      <e.g. TSK-08>
Severity:     Critical / High / Medium / Low
Signed in as: <role and email>
Build:        <git commit or date>
Steps:        1. … 2. … 3. …
Expected:     …
Actual:       … (include the exact message shown)
Attachments:  screenshot, browser console errors (F12 → Console), time of the attempt
```

For server errors, note the time so the developer can find it in the backend log.

---

## 9. Sign-off checklist

- [ ] Automated suites pass (backend 50, e2e 12; frontend typecheck, lint and build clean)
- [ ] Smoke test passes ([§ 2](#2-smoke-test-about-10-minutes))
- [ ] E2E-1, E2E-2 and E2E-3 pass
- [ ] All module tests in [§ 5](#5-module-test-cases) pass, or failures are logged with a severity
- [ ] Role matrix verified for all four roles
- [ ] Tailor workspace checked on a real phone
- [ ] Upgrade checks (REG) pass on a copy of the development database
- [ ] No open Critical or High defects
