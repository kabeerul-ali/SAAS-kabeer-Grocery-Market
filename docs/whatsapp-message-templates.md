# WhatsApp Business Message Templates — Kabeer Grocery Market

**Document status:** Copy and template specification  
**Target channel:** WhatsApp Business Platform / Cloud API  
**Default language:** English (en)  
**Brand name:** Kabeer Grocery Market  
**Scope reviewed:** Current `ui-polish` application events in customer authentication, shop registration, orders, COD collection, shop quota and persisted notifications.

> Important: WhatsApp delivery is not integrated in the current application. The application currently sends email and in-app notifications through its existing services. These are ready-to-submit WhatsApp template drafts; they do not mean WhatsApp messages are being sent today. Meta must approve templates before production use.

## Template count

- **14 core templates** cover the OTP and transactional notifications currently represented in the application.
- **4 optional templates** are included for useful security/account actions that are not currently implemented as notification events.
- **Total documented: 18 templates.**

Meta template categories used:
- **AUTHENTICATION:** one-time passwords and verification codes.
- **UTILITY:** account, payment, order and operational updates requested or expected as part of a transaction.

All variable placeholders use Meta's numbered format (`{{1}}`, `{{2}}`, etc.). Replace each variable with a value from the trusted backend. Do not pass prices, payment status, order status or OTP values supplied by the browser without server-side verification.

---

# A. Core templates — current application events (14)

## 1. Customer signup OTP

- **Template name:** `kgm_customer_signup_otp`
- **Category:** AUTHENTICATION
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** Customer requests signup OTP.
- **Variables:** `{{1}} = OTP`
- **Header:** None
- **Body:**

  Your Kabeer Grocery Market verification code is {{1}}. Do not share this code with anyone.

- **Footer:** This code expires in 10 minutes.
- **Button:** Copy code (OTP authentication button)
- **Sample:** Your Kabeer Grocery Market verification code is 482916. Do not share this code with anyone.

## 2. Shop owner email verification OTP

- **Template name:** `kgm_shop_owner_verification_otp`
- **Category:** AUTHENTICATION
- **Language:** English (en)
- **Recipient:** Shop owner / applicant
- **Trigger:** Shop owner starts shop registration and requests email verification.
- **Variables:** `{{1}} = OTP`
- **Header:** None
- **Body:**

  Your Kabeer Grocery Market shop-owner verification code is {{1}}. Do not share this code with anyone.

- **Footer:** This code expires in 10 minutes.
- **Button:** Copy code (OTP authentication button)
- **Sample:** Your Kabeer Grocery Market shop-owner verification code is 482916. Do not share this code with anyone.

## 3. Password reset OTP

- **Template name:** `kgm_password_reset_otp`
- **Category:** AUTHENTICATION
- **Language:** English (en)
- **Recipient:** Customer or shop owner with an eligible account
- **Trigger:** User requests password reset.
- **Variables:** `{{1}} = OTP`
- **Header:** None
- **Body:**

  Your Kabeer Grocery Market password reset code is {{1}}. If you did not request a password reset, do not share this code and ignore this message.

- **Footer:** This code expires in 10 minutes.
- **Button:** Copy code (OTP authentication button)
- **Sample:** Your Kabeer Grocery Market password reset code is 482916. If you did not request a password reset, do not share this code and ignore this message.

## 4. Customer welcome / account created

- **Template name:** `kgm_customer_welcome`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** Customer successfully verifies signup OTP and account is created.
- **Variables:** `{{1}} = Customer first name`
- **Body:**

  Hello {{1}}, welcome to Kabeer Grocery Market!

  Your customer account has been created successfully. You can now discover nearby grocery shops, browse products and place Cash on Delivery orders.

  Thank you for joining us. Happy shopping!

- **Sample:** Hello Amaan, welcome to Kabeer Grocery Market! Your customer account has been created successfully. You can now discover nearby grocery shops, browse products and place Cash on Delivery orders. Thank you for joining us. Happy shopping!

## 5. Shop registration payment received

- **Template name:** `kgm_shop_registration_payment_received`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Backend verifies and captures the Razorpay shop-registration payment.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`, `{{3}} = Amount (INR)`, `{{4}} = Payment reference`
- **Body:**

  Hello {{1}},

  We have successfully verified the shop registration payment for *{{2}}*.

  Amount received: ₹{{3}}
  Payment reference: {{4}}

  Your registration is now submitted for administrator review. Your shop will become active only after approval.

  Thank you,  
  Kabeer Grocery Market

- **Sample:** Hello Ravi, We have successfully verified the shop registration payment for Fresh Mart. Amount received: ₹2000.00. Payment reference: pay_123456. Your registration is now submitted for administrator review. Your shop will become active only after approval.

## 6. Shop approved

- **Template name:** `kgm_shop_approved`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Administrator approves a pending shop.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`
- **Body:**

  Congratulations {{1}}!

  Your shop *{{2}}* has been approved on Kabeer Grocery Market and is now active.

  You can sign in to your shop-owner dashboard, manage your products and start receiving eligible customer orders.

  Welcome aboard!

- **Sample:** Congratulations Ravi! Your shop Fresh Mart has been approved on Kabeer Grocery Market and is now active. You can sign in to your shop-owner dashboard, manage your products and start receiving eligible customer orders. Welcome aboard!

## 7. Shop registration not approved

- **Template name:** `kgm_shop_registration_rejected`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Administrator rejects a pending shop registration.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`, `{{3}} = Rejection reason`
- **Body:**

  Hello {{1}},

  We are sorry to inform you that the registration request for *{{2}}* could not be approved at this time.

  Reason: {{3}}

  Please review the reason above. If you need clarification, contact Kabeer Grocery Market support.

- **Sample:** Hello Ravi, We are sorry to inform you that the registration request for Fresh Mart could not be approved at this time. Reason: The submitted shop address could not be verified. Please review the reason above. If you need clarification, contact Kabeer Grocery Market support.

## 8. Customer order placed

- **Template name:** `kgm_customer_order_placed`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** A new parent order and its shop orders are committed successfully.
- **Variables:** `{{1}} = Customer name`, `{{2}} = Order number`, `{{3}} = Total amount (INR)`, `{{4}} = Number of shops`
- **Body:**

  Hello {{1}}, your order has been placed successfully!

  Order number: {{2}}
  Order total: ₹{{3}}
  Shops in this order: {{4}}
  Payment method: Cash on Delivery

  Each shop will prepare and deliver its items independently. You can check order progress in your Kabeer Grocery Market account.

  Thank you for shopping with us!

- **Sample:** Hello Amaan, your order has been placed successfully! Order number: FL-ABC123. Order total: ₹850.00. Shops in this order: 2. Payment method: Cash on Delivery. Each shop will prepare and deliver its items independently. You can check order progress in your Kabeer Grocery Market account. Thank you for shopping with us!

## 9. New order received — shop owner

- **Template name:** `kgm_shop_owner_new_order`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** A shop order is committed for the owner's shop.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`, `{{3}} = Order number`, `{{4}} = Shop order amount (INR)`
- **Body:**

  Hello {{1}}, you have received a new order for *{{2}}*.

  Order number: {{3}}
  Your shop order total: ₹{{4}}
  Payment method: Cash on Delivery

  Please sign in to your owner dashboard to review the items and update the order status. Please prepare and fulfil only the items assigned to your shop.

- **Sample:** Hello Ravi, you have received a new order for Fresh Mart. Order number: FL-ABC123. Your shop order total: ₹500.00. Payment method: Cash on Delivery. Please sign in to your owner dashboard to review the items and update the order status. Please prepare and fulfil only the items assigned to your shop.

## 10. Order status update

- **Template name:** `kgm_order_status_update`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** Shop owner or administrator changes a shop order to confirmed, shipped or delivered.
- **Variables:** `{{1}} = Customer name`, `{{2}} = Order number`, `{{3}} = Shop name`, `{{4}} = New status (Confirmed / Shipped / Delivered)`
- **Body:**

  Hello {{1}}, there is an update on your order.

  Order number: {{2}}
  Shop: {{3}}
  Current status: {{4}}

  You can open your Kabeer Grocery Market account to view the latest order details. For a multi-shop order, other shops may have separate delivery updates.

  Thank you!

- **Sample:** Hello Amaan, there is an update on your order. Order number: FL-ABC123. Shop: Fresh Mart. Current status: Shipped. You can open your Kabeer Grocery Market account to view the latest order details. For a multi-shop order, other shops may have separate delivery updates. Thank you!

## 11. Order cancelled

- **Template name:** `kgm_order_cancelled`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** A shop order is cancelled by an authorized customer, shop owner or administrator.
- **Variables:** `{{1}} = Customer name`, `{{2}} = Order number`, `{{3}} = Shop name`, `{{4}} = Cancellation reason (or approved neutral text)`, `{{5}} = Cancelled shop-order amount (INR)`
- **Body:**

  Hello {{1}},

  The items from *{{3}}* in your order {{2}} have been cancelled.

  Amount for this shop order: ₹{{5}}
  Reason: {{4}}

  If your order contains items from other shops, those shop orders may continue separately. This order was placed using Cash on Delivery, so no online grocery payment refund is due for this cancelled shop order.

  You can view the updated order in your account.

- **Sample:** Hello Amaan, The items from Fresh Mart in your order FL-ABC123 have been cancelled. Amount for this shop order: ₹500.00. Reason: Cancelled before shop confirmation. If your order contains items from other shops, those shop orders may continue separately. This order was placed using Cash on Delivery, so no online grocery payment refund is due for this cancelled shop order. You can view the updated order in your account.

## 12. COD payment collected

- **Template name:** `kgm_cod_payment_collected`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer
- **Trigger:** Shop owner marks COD as collected after the shop order is delivered.
- **Variables:** `{{1}} = Customer name`, `{{2}} = Order number`, `{{3}} = Shop name`, `{{4}} = Amount collected (INR)`
- **Body:**

  Hello {{1}},

  The shop has recorded your Cash on Delivery payment as collected.

  Order number: {{2}}
  Shop: {{3}}
  Amount recorded as collected: ₹{{4}}

  Please keep this message for your records. If this payment status does not look correct, contact the shop or Kabeer Grocery Market support.

- **Sample:** Hello Amaan, The shop has recorded your Cash on Delivery payment as collected. Order number: FL-ABC123. Shop: Fresh Mart. Amount recorded as collected: ₹500.00. Please keep this message for your records. If this payment status does not look correct, contact the shop or Kabeer Grocery Market support.

## 13. Shop order quota exhausted

- **Template name:** `kgm_shop_quota_exhausted`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** A committed order takes the shop to or beyond its configured order quota.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`, `{{3}} = Quota limit (INR)`, `{{4}} = Quota consumed (INR)`
- **Body:**

  Hello {{1}},

  The order quota for *{{2}}* has been exhausted.

  Quota limit: ₹{{3}}
  Quota consumed: ₹{{4}}

  Your shop has temporarily stopped accepting new orders. Orders already received can still be completed.

  You may review quota eligibility and the reset fee in your owner dashboard. A quota reset takes effect only after the required payment is successfully verified.

- **Sample:** Hello Ravi, The order quota for Fresh Mart has been exhausted. Quota limit: ₹10000.00. Quota consumed: ₹10350.00. Your shop has temporarily stopped accepting new orders. Orders already received can still be completed. You may review quota eligibility and the reset fee in your owner dashboard. A quota reset takes effect only after the required payment is successfully verified.

## 14. Quota reset payment successful

- **Template name:** `kgm_quota_reset_success`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Razorpay payment is verified as captured and the quota reset transaction commits successfully.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`, `{{3}} = Reset fee paid (INR)`, `{{4}} = Payment reference`, `{{5}} = New quota limit (INR)`
- **Body:**

  Hello {{1}},

  Your quota reset payment for *{{2}}* has been verified successfully.

  Amount paid: ₹{{3}}
  Payment reference: {{4}}
  New quota limit: ₹{{5}}
  Quota consumed: ₹0.00

  Your quota has been reset. Your shop can accept new orders again if it is otherwise active and enabled.

  Thank you,  
  Kabeer Grocery Market

- **Sample:** Hello Ravi, Your quota reset payment for Fresh Mart has been verified successfully. Amount paid: ₹120.00. Payment reference: pay_789456. New quota limit: ₹10000.00. Quota consumed: ₹0.00. Your quota has been reset. Your shop can accept new orders again if it is otherwise active and enabled. Thank you, Kabeer Grocery Market.

---

# B. Recommended future templates — not currently emitted by application events (4)

These are included because they are useful for a complete production messaging plan, but must not be wired until the corresponding product workflow exists and has been approved.

## 15. Account deletion confirmation

- **Template name:** `kgm_account_deletion_confirmation`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer or shop owner
- **Trigger:** Only after a secure account-deletion request workflow is implemented.
- **Variables:** `{{1}} = Account holder name`, `{{2}} = Request/reference ID`, `{{3}} = Effective date/time or review status`
- **Body:**

  Hello {{1}},

  We have received your request to delete your Kabeer Grocery Market account.

  Request reference: {{2}}
  Current status: {{3}}

  If you did not make this request, contact our support team immediately. Your account will not be deleted merely because this message was sent; the request must pass the platform's verification and retention checks.

- **Sample:** Hello Amaan, We have received your request to delete your Kabeer Grocery Market account. Request reference: DEL-1024. Current status: Pending verification. If you did not make this request, contact our support team immediately. Your account will not be deleted merely because this message was sent; the request must pass the platform's verification and retention checks.

## 16. Password changed security alert

- **Template name:** `kgm_password_changed_alert`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Customer or shop owner
- **Trigger:** Only after a password-change notification event is added to the backend.
- **Variables:** `{{1}} = Account holder name`, `{{2}} = Date and time`
- **Body:**

  Hello {{1}},

  The password for your Kabeer Grocery Market account was changed on {{2}}.

  If you made this change, no further action is needed. If you did not change your password, contact support immediately and secure your account.

- **Sample:** Hello Amaan, The password for your Kabeer Grocery Market account was changed on 1 December 2026 at 10:30 AM IST. If you made this change, no further action is needed. If you did not change your password, contact support immediately and secure your account.

## 17. Shop order acceptance paused

- **Template name:** `kgm_shop_order_acceptance_paused`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Only after an explicit owner/admin order-acceptance notification event is added.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`
- **Body:**

  Hello {{1}},

  Order acceptance for *{{2}}* is currently paused. Your shop will not receive new customer orders while this setting remains off.

  Existing orders are not affected. You can review your shop status in the owner dashboard.

- **Sample:** Hello Ravi, Order acceptance for Fresh Mart is currently paused. Your shop will not receive new customer orders while this setting remains off. Existing orders are not affected. You can review your shop status in the owner dashboard.

## 18. Shop order acceptance resumed

- **Template name:** `kgm_shop_order_acceptance_resumed`
- **Category:** UTILITY
- **Language:** English (en)
- **Recipient:** Shop owner
- **Trigger:** Only after an explicit owner/admin order-acceptance notification event is added and backend confirms the shop is eligible.
- **Variables:** `{{1}} = Owner name`, `{{2}} = Shop name`
- **Body:**

  Hello {{1}},

  Order acceptance for *{{2}}* has been turned on. Your shop can receive new orders while it remains active, approved and within its order quota.

  Please keep your product availability and stock information up to date.

- **Sample:** Hello Ravi, Order acceptance for Fresh Mart has been turned on. Your shop can receive new orders while it remains active, approved and within its order quota. Please keep your product availability and stock information up to date.

---

# C. Implementation and approval notes

1. **Current application coverage:** The 14 core templates correspond to customer signup OTP, shop-owner verification OTP, password reset OTP, customer welcome, shop registration payment received, shop approval/rejection, customer order placed, owner new order, order status updates, order cancellation, COD collection, quota exhaustion and quota reset success.
2. **Not yet a WhatsApp integration:** Current backend uses Nodemailer and persisted in-app notifications. No WhatsApp Business API credentials, sender, webhook or template dispatch integration was found in the reviewed code.
3. **Meta approval:** Submit each template in WhatsApp Manager with the exact name, category and language. Meta may reclassify or reject templates. Do not assume approval.
4. **OTP security:** Use Meta Authentication templates and the supported one-tap/copy-code OTP button configuration where available. Keep OTP validity at 10 minutes to match the current backend. Never log or store plaintext OTP values for WhatsApp retries.
5. **Utility classification:** Messages must be transactional and tied to a user action or an existing order/account. Do not add promotional copy, coupons or upsells to utility templates. Marketing messages require separate consent and an appropriate marketing template.
6. **Variables:** Provide realistic sample values for every placeholder when submitting to Meta. Keep variable positions consistent. Avoid putting a variable at the very beginning or end of a template body.
7. **Order cancellation:** The platform uses Cash on Delivery for grocery orders. Do not tell customers that an online grocery payment was refunded. Shop registration and quota reset are separate Razorpay payments and must not be confused with COD order amounts.
8. **Multi-vendor orders:** Send order status/cancellation updates per ShopOrder, not as if every shop in the parent order had the same status. The parent order can contain multiple independently fulfilled shop orders.
9. **Payment truth:** Send payment-success messages only after backend signature/provider verification and successful database commit. A payment order being created or a checkout window being opened is not payment success.
10. **Deduplication:** Reuse the existing event deduplication concept. WhatsApp retries must not send duplicate messages for the same committed event. Use stable event IDs and record provider message IDs/status.
11. **Privacy:** Send messages only to the phone number verified/authorized for that recipient. Do not expose another customer's order, address, phone, shop-owner details or account information.
12. **Deletion and retention:** Do not promise immediate permanent deletion until the application has a real deletion workflow that handles financial records, order history, legal retention and audit requirements.

## Suggested submission order

1. Submit the three AUTHENTICATION templates first.
2. Submit customer welcome and shop registration/approval templates.
3. Submit order placed, new shop order, status update and cancellation templates.
4. Submit COD collected and quota/payment templates.
5. Submit the four future templates only after their corresponding backend workflows exist.

## Current implementation status

- **Documented:** 18 WhatsApp message templates (14 current-event drafts + 4 future recommendations).
- **WhatsApp API integration:** Not implemented.
- **Meta approval:** Not submitted / not verified.
- **Live delivery test:** Not performed.
- **Credentials required for a future integration:** WhatsApp Business Account, Meta app, WhatsApp Business phone number/Phone Number ID, permanent or system-user access token, webhook verification token, and approved template names. Store secrets only in backend environment configuration; never expose them through Vite variables.
