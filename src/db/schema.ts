import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// 1. Users (anchored on Firebase Auth UID + immutable publicId ZAY-XXXXXX)
export const users = pgTable(
  'users',
  {
    uid: text('uid').primaryKey(), // Firebase Auth UID
    publicId: text('public_id').notNull().unique(), // Immutable ZAY-XXXXXX
    email: text('email').unique(),
    phone: text('phone').unique(),
    primaryProvider: text('primary_provider').notNull().default('google'), // 'google' | 'phone' | 'facebook'
    emailVerified: boolean('email_verified').notNull().default(false),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    role: text('role').notNull().default('normal_user'), // 'normal_user' | 'support_staff' | 'moderator' | 'admin' | 'super_admin'
    accountStatus: text('account_status').notNull().default('active'), // 'active' | 'suspended' | 'banned'
    banReason: text('ban_reason'),
    referredByUid: text('referred_by_uid'),
    customTitleId: text('custom_title_id'),
    customTitleExpiresAt: timestamp('custom_title_expires_at', { withTimezone: true }),
    customTitleAssignedBy: text('custom_title_assigned_by'),
    customTitleAssignedAt: timestamp('custom_title_assigned_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    adminNotes: jsonb('admin_notes')
      .$type<Array<{ id: string; note: string; authorUid: string; authorName: string; createdAt: string }>>()
      .notNull()
      .default([]),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('users_role_idx').on(t.role),
    index('users_status_idx').on(t.accountStatus),
    index('users_public_id_idx').on(t.publicId),
  ]
);

// 2. Auth Identities (supports multi-provider linking without duplicate profiles)
export const authIdentities = pgTable(
  'auth_identities',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    provider: text('provider').notNull(), // 'google.com' | 'phone' | 'facebook.com'
    providerSubject: text('provider_subject').notNull(),
    email: text('email'),
    phone: text('phone'),
    verified: boolean('verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('auth_identities_provider_subject_idx').on(t.provider, t.providerSubject),
    index('auth_identities_user_idx').on(t.userUid),
  ]
);

// Reserved immutable Public IDs (never reused even if account removed)
export const reservedPublicIds = pgTable('reserved_public_ids', {
  publicId: text('public_id').primaryKey(),
  userUid: text('user_uid').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Server-side Sessions (backed in DB, signed HTTP-only cookies + Bearer tokens)
export const userSessions = pgTable(
  'user_sessions',
  {
    sid: text('sid').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    identifier: text('identifier').notNull(),
    provider: text('provider').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
  },
  (t) => [index('user_sessions_uid_idx').on(t.userUid)]
);

// 3. Profiles (separate table from auth identity)
export const profiles = pgTable(
  'profiles',
  {
    userUid: text('user_uid')
      .primaryKey()
      .references(() => users.uid, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    handle: text('handle').notNull(),
    photoUrl: text('photo_url'),
    coverUrl: text('cover_url'),
    bio: text('bio').notNull().default(''),
    gender: text('gender').notNull().default('Male'),
    age: integer('age').notNull().default(21),
    country: text('country').notNull().default('India'),
    ornament: text('ornament').notNull().default('crown'),
    equippedFrameId: text('equipped_frame_id'),
    equippedRingId: text('equipped_ring_id'),
    equippedEntryId: text('equipped_entry_id'),
    equippedRoomBubbleId: text('equipped_room_bubble_id'),
    equippedPrivateBubbleId: text('equipped_private_bubble_id'),
    equippedRoomBgId: text('equipped_room_bg_id'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    cpPartnerUid: text('cp_partner_uid'),
    themeMode: text('theme_mode').notNull().default('light'),
    themeExplicit: boolean('theme_explicit').notNull().default(false),
    equippedEmoteId: text('equipped_emote_id'),
    equippedProfileAnimationId: text('equipped_profile_animation_id'),
    showJoinedRooms: boolean('show_joined_rooms').notNull().default(true),
    hideLastSeen: boolean('hide_last_seen').notNull().default(false),
    hideGuardList: boolean('hide_guard_list').notNull().default(false),
    hideServerGiftNotifications: boolean('hide_server_gift_notifications').notNull().default(false),
    customFrameUrl: text('custom_frame_url'),
    customFrameName: text('custom_frame_name'),
    customFrameRedeemedAt: timestamp('custom_frame_redeemed_at', { withTimezone: true }),
    customOgPacketCoverUrl: text('custom_og_packet_cover_url'),
    customRainPacketUrl: text('custom_rain_packet_url'),
    customVipTitleText: text('custom_vip_title_text'),
    customVipTitleColor: text('custom_vip_title_color'),
    customVipTitleStyle: text('custom_vip_title_style'),
    newbieFrameGrantedAt: timestamp('newbie_frame_granted_at', { withTimezone: true }),
    userLevel: integer('user_level').notNull().default(1),
    userXp: integer('user_xp').notNull().default(0),
    profileCompleted: boolean('profile_completed').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('profiles_display_name_idx').on(t.displayName),
    index('profiles_handle_idx').on(t.handle),
  ]
);

// 4. Wallets (atomic coin ledger anchor; starts at 0)
export const wallets = pgTable('wallets', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  coins: bigint('coins', { mode: 'number' }).notNull().default(0),
  totalPurchasedCoins: bigint('total_purchased_coins', { mode: 'number' }).notNull().default(0),
  totalSpentCoins: bigint('total_spent_coins', { mode: 'number' }).notNull().default(0),
  totalReceivedCoins: bigint('total_received_coins', { mode: 'number' }).notNull().default(0),
  isFrozen: boolean('is_frozen').notNull().default(false),
  firstTopupUsedAt: timestamp('first_topup_used_at', { withTimezone: true }),
  firstTopupOrderId: text('first_topup_order_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 5. Wallet Transactions (immutable ledger with idempotency keys)
export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: serial('id').primaryKey(),
    txId: text('tx_id').notNull().unique(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'topup_credit' | 'admin_credit' | 'admin_deduct' | 'transfer_out' | 'transfer_in' | 'gift_spend' | 'gift_receive' | 'shop_spend' | 'task_reward' | 'game_reward' | 'refund_reversal'
    amount: bigint('amount', { mode: 'number' }).notNull(),
    balanceAfter: bigint('balance_after', { mode: 'number' }).notNull(),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    idempotencyKey: text('idempotency_key').unique(),
    description: text('description').notNull(),
    actorUid: text('actor_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('wallet_tx_user_idx').on(t.userUid),
    index('wallet_tx_created_idx').on(t.createdAt),
  ]
);

// 6. Payment Orders (Permanent UPI QR + UTR + Screenshot + Admin Approval)
export const paymentOrders = pgTable(
  'payment_orders',
  {
    orderId: text('order_id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    orderType: text('order_type').notNull(), // 'vip' | 'coins'
    packageId: text('package_id').notNull(),
    packageName: text('package_name').notNull(),
    amountInr: integer('amount_inr').notNull(),
    originalAmountInr: integer('original_amount_inr'),
    discountAmountInr: integer('discount_amount_inr').notNull().default(0),
    discountReason: text('discount_reason'),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull().default(0),
    baseCoinsAmount: bigint('base_coins_amount', { mode: 'number' }).notNull().default(0),
    isFirstTopupBonus: boolean('is_first_topup_bonus').notNull().default(false),
    grantedVipLevel: integer('granted_vip_level').notNull().default(0),
    vipDurationDays: integer('vip_duration_days').notNull().default(0),
    bonusGrowth: integer('bonus_growth').notNull().default(0),
    offerPayloadJson: jsonb('offer_payload_json').$type<Record<string, unknown>>(),
    upiIdUsed: text('upi_id_used').notNull().default(''),
    qrVersionId: integer('qr_version_id'),
    accountNameUsed: text('account_name_used'),
    providerUsed: text('provider_used'),
    qrDataUrlSnapshot: text('qr_data_url_snapshot'),
    utrNumber: text('utr_number').unique(),
    accountHolderName: text('account_holder_name'),
    paymentDateTime: text('payment_date_time'),
    screenshotDataUrl: text('screenshot_data_url'),
    payerNote: text('payer_note'),
    status: text('status').notNull().default('awaiting_payment'), // 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected' | 'cancelled'
    reviewedByUid: text('reviewed_by_uid'),
    reviewNote: text('review_note'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (t) => [
    index('payment_orders_user_idx').on(t.userUid),
    index('payment_orders_status_idx').on(t.status),
    index('payment_orders_user_status_created_idx').on(t.userUid, t.status, t.createdAt),
  ]
);

// 6b. Dynamic Payment QR Versions & Audit Trail
export const paymentQrVersions = pgTable(
  'payment_qr_versions',
  {
    id: serial('id').primaryKey(),
    versionNumber: integer('version_number').notNull(),
    accountName: text('account_name').notNull(),
    upiId: text('upi_id').notNull(),
    provider: text('provider').notNull(),
    customQrDataUrl: text('custom_qr_data_url'),
    qrPreviewDataUrl: text('qr_preview_data_url'),
    note: text('note').notNull().default(''),
    active: boolean('active').notNull().default(true),
    screens: jsonb('screens').$type<string[]>().notNull().default(['coins', 'vip']),
    updatedByUid: text('updated_by_uid'),
    updatedByName: text('updated_by_name'),
    changeSummary: text('change_summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('payment_qr_versions_created_idx').on(t.createdAt)]
);

// 7. VIP Packages & Coin Packages (Admin-configurable)
export const vipPackages = pgTable('vip_packages', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  priceInr: integer('price_inr').notNull(),
  durationDays: integer('duration_days').notNull(),
  grantedVipLevel: integer('granted_vip_level').notNull(),
  bonusGrowth: integer('bonus_growth').notNull(),
  perks: jsonb('perks').$type<string[]>().notNull().default([]),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const coinPackages = pgTable('coin_packages', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  coins: bigint('coins', { mode: 'number' }).notNull(),
  bonusCoins: bigint('bonus_coins', { mode: 'number' }).notNull().default(0),
  priceInr: integer('price_inr').notNull(),
  highlight: text('highlight'),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. VIP Memberships (starts at VIP 0 Inactive; NEVER granted by login/tasks/charm/ranking)
export const vipMemberships = pgTable('vip_memberships', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  vipLevel: integer('vip_level').notNull().default(0), // 0..18
  vipStatus: text('vip_status').notNull().default('inactive'), // 'inactive' | 'active' | 'expired'
  vipGrowth: integer('vip_growth').notNull().default(0),
  activatedByOrderId: text('activated_by_order_id'),
  activatedByAdminUid: text('activated_by_admin_uid'),
  planLabel: text('plan_label'),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  lastDecayDateKey: text('last_decay_date_key'),
  lastDecayAt: timestamp('last_decay_at', { withTimezone: true }),
  graceDaysApplied: integer('grace_days_applied').notNull().default(15),
  customBenefits: jsonb('custom_benefits').$type<string[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8b. VIP Subscription Grant & Renewal History (distinct from payment_orders)
export const vipSubscriptionHistory = pgTable(
  'vip_subscription_history',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    action: text('action').notNull(), // 'activate' | 'renew' | 'admin_grant' | 'super_admin_override'
    source: text('source').notNull(), // 'payment_order' | 'admin_grant' | 'super_admin_override'
    orderId: text('order_id'),
    packageId: text('package_id'),
    packageName: text('package_name'),
    months: integer('months').notNull().default(0),
    durationDays: integer('duration_days').notNull().default(0),
    startingVipLevel: integer('starting_vip_level').notNull().default(1),
    resultingVipLevel: integer('resulting_vip_level').notNull().default(1),
    previousExpiresAt: timestamp('previous_expires_at', { withTimezone: true }),
    newExpiresAt: timestamp('new_expires_at', { withTimezone: true }),
    actorUid: text('actor_uid'),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('vip_sub_history_user_idx').on(t.userUid),
    index('vip_sub_history_created_idx').on(t.createdAt),
  ]
);

// 8c. VIP Point Ledger (tracks gifting points & post-grace daily decay)
export const vipPointLedger = pgTable(
  'vip_point_ledger',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    vipLevelAfter: integer('vip_level_after').notNull(),
    source: text('source').notNull(), // 'gift_spend' | 'decay' | 'migration' | 'super_admin_override'
    referenceId: text('reference_id'),
    idempotencyKey: text('idempotency_key').unique(),
    description: text('description').notNull(),
    actorUid: text('actor_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('vip_point_ledger_user_idx').on(t.userUid),
    index('vip_point_ledger_source_idx').on(t.source),
  ]
);

// 9. VIP Progression Rules (VIP 1 -> 18 cumulative points)
export const vipProgressionRules = pgTable('vip_progression_rules', {
  level: integer('level').primaryKey(),
  title: text('title').notNull(),
  requiredPoints: integer('required_points').notNull(),
  stepPoints: integer('step_points').notNull(),
  badgeColor: text('badge_color').notNull(),
  benefits: jsonb('benefits').$type<string[]>().notNull().default([]),
});

// 10. Gifts (CRUD in /admin)
export const gifts = pgTable('gifts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  cost: integer('cost').notNull(),
  charmValue: integer('charm_value').notNull(),
  randomCoinsMin: integer('random_coins_min').notNull().default(0),
  randomCoinsMax: integer('random_coins_max').notNull().default(0),
  rarity: text('rarity').notNull().default('Standard'),
  primaryColor: text('primary_color').notNull(),
  secondaryColor: text('secondary_color').notNull(),
  description: text('description').notNull(),
  particleStyle: text('particle_style').notNull(),
  giftNumber: integer('gift_number').notNull().default(1),
  artworkUrl: text('artwork_url'),
  animationUrl: text('animation_url'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 10b. User-Submitted Custom Gifts (Pending -> Admin Review/Edit -> Approved in Catalog)
export const customGifts = pgTable(
  'custom_gifts',
  {
    id: text('id').primaryKey(),
    creatorUid: text('creator_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    cost: integer('cost').notNull(),
    charmValue: integer('charm_value').notNull(),
    rarity: text('rarity').notNull().default('Signature'),
    description: text('description').notNull(),
    primaryColor: text('primary_color').notNull().default('#A855F7'),
    secondaryColor: text('secondary_color').notNull().default('#38BDF8'),
    particleStyle: text('particle_style').notNull().default('crown'),
    artworkUrl: text('artwork_url'),
    animationVideoUrl: text('animation_video_url'),
    videoFileName: text('video_file_name'),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    approvedGiftId: text('approved_gift_id'),
    reviewedByUid: text('reviewed_by_uid'),
    reviewNote: text('review_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('custom_gifts_status_idx').on(t.status),
    index('custom_gifts_creator_idx').on(t.creatorUid),
  ]
);

// 11. Gift Transactions
export const giftTransactions = pgTable(
  'gift_transactions',
  {
    id: serial('id').primaryKey(),
    txId: text('tx_id').notNull().unique(),
    senderUid: text('sender_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    recipientUid: text('recipient_uid').notNull(),
    roomId: text('room_id'),
    giftId: text('gift_id').notNull(),
    giftName: text('gift_name').notNull(),
    quantity: integer('quantity').notNull(),
    coinsSpent: bigint('coins_spent', { mode: 'number' }).notNull(),
    coinsCreditedToRecipient: bigint('coins_credited_to_recipient', { mode: 'number' }).notNull(),
    charmAwarded: bigint('charm_awarded', { mode: 'number' }).notNull(),
    vipGrowthAwarded: integer('vip_growth_awarded').notNull().default(0),
    customMessage: text('custom_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('gift_tx_sender_idx').on(t.senderUid),
    index('gift_tx_recipient_idx').on(t.recipientUid),
  ]
);

// 12. Voice Rooms (10 / 15 / 19 seats; default 12 active speakers + owner fixed + partner right)
export const voiceRooms = pgTable(
  'voice_rooms',
  {
    id: text('id').primaryKey(),
    roomCode: text('room_code').notNull().unique(),
    title: text('title').notNull(),
    topic: text('topic').notNull().default(''),
    category: text('category').notNull().default('Popular'),
    ownerUid: text('owner_uid').notNull(),
    hostName: text('host_name').notNull(),
    seatCapacity: integer('seat_capacity').notNull().default(15),
    activeSpeakerSlots: integer('active_speaker_slots').notNull().default(12),
    isOfficial: boolean('is_official').notNull().default(false),
    isLocked: boolean('is_locked').notNull().default(false),
    passcodeHash: text('passcode_hash'),
    bgThemeId: text('bg_theme_id'),
    bgUrl: text('bg_url'),
    dpUrl: text('dp_url'),
    animatedSeatId: text('animated_seat_id'),
    customRoomIdUpdatedAt: timestamp('custom_room_id_updated_at', { withTimezone: true }),
    roomLevel: integer('room_level').notNull().default(1),
    roomXp: bigint('room_xp', { mode: 'number' }).notNull().default(0),
    ambiance: text('ambiance').notNull().default('indigo'),
    adminUids: jsonb('admin_uids').$type<string[]>().notNull().default([]),
    lockedSeats: jsonb('locked_seats').$type<number[]>().notNull().default([]),
    roomSettings: jsonb('room_settings').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('active'), // 'active' | 'closed'
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedReason: text('closed_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('voice_rooms_status_idx').on(t.status)]
);

// 13. Room Participants
export const roomParticipants = pgTable(
  'room_participants',
  {
    id: serial('id').primaryKey(),
    roomId: text('room_id')
      .notNull()
      .references(() => voiceRooms.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    seatIndex: integer('seat_index'), // null = listener; 0 = owner fixed
    role: text('role').notNull().default('listener'), // 'owner' | 'admin' | 'moderator' | 'speaker' | 'listener'
    isMuted: boolean('is_muted').notNull().default(false),
    isSpeaking: boolean('is_speaking').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('room_participants_unique_idx').on(t.roomId, t.userUid),
    index('room_participants_room_idx').on(t.roomId),
  ]
);

// 14. Messages (Private DMs + Voice Room chat)
export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    scope: text('scope').notNull(), // 'dm' | 'room'
    threadId: text('thread_id').notNull(),
    senderUid: text('sender_uid').notNull(),
    recipientUid: text('recipient_uid'),
    body: text('body').notNull(),
    imageUrl: text('image_url'),
    kind: text('kind').notNull().default('chat'),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('messages_thread_idx').on(t.threadId, t.createdAt),
    index('messages_recipient_idx').on(t.recipientUid, t.readAt),
    index('messages_scope_users_idx').on(t.scope, t.senderUid, t.recipientUid, t.createdAt),
  ]
);

// 15. Friends & Blocks
export const friends = pgTable(
  'friends',
  {
    id: serial('id').primaryKey(),
    requesterUid: text('requester_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    addresseeUid: text('addressee_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'rejected' | 'blocked'
    bondTag: text('bond_tag'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('friends_pair_unique_idx').on(t.requesterUid, t.addresseeUid),
    index('friends_addressee_idx').on(t.addresseeUid),
    index('friends_requester_status_idx').on(t.requesterUid, t.status),
    index('friends_addressee_status_idx').on(t.addresseeUid, t.status),
  ]
);

// 16. Posts (Moments)
export const posts = pgTable(
  'posts',
  {
    id: text('id').primaryKey(),
    authorUid: text('author_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    mediaType: text('media_type').notNull().default('photo'), // 'photo' | 'video' | 'text'
    mediaUrl: text('media_url'),
    caption: text('caption').notNull(),
    likesCount: integer('likes_count').notNull().default(0),
    commentsCount: integer('comments_count').notNull().default(0),
    sharesCount: integer('shares_count').notNull().default(0),
    isGlobal: boolean('is_global').notNull().default(false),
    status: text('status').notNull().default('active'), // 'active' | 'hidden' | 'removed'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('posts_author_idx').on(t.authorUid), index('posts_created_idx').on(t.createdAt)]
);

// 17. Comments
export const comments = pgTable(
  'comments',
  {
    id: serial('id').primaryKey(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorUid: text('author_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('comments_post_idx').on(t.postId)]
);

// 18. Likes
export const likes = pgTable(
  'likes',
  {
    id: serial('id').primaryKey(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('likes_post_user_unique_idx').on(t.postId, t.userUid)]
);

// 19. Charm Records (immutable audit of charm growth; starts at 0, NEVER touches VIP)
export const charmRecords = pgTable(
  'charm_records',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    delta: bigint('delta', { mode: 'number' }).notNull(),
    totalAfter: bigint('total_after', { mode: 'number' }).notNull(),
    source: text('source').notNull(), // 'gift_received' | 'admin_adjust' | 'event_bonus'
    referenceId: text('reference_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('charm_records_user_idx').on(t.userUid)]
);

// 20. Rankings (Top 50 Weekly, Monthly, Overall)
export const rankings = pgTable(
  'rankings',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    periodKey: text('period_key').notNull(), // 'overall' | 'weekly-YYYY-Www' | 'monthly-YYYY-MM'
    charmScore: bigint('charm_score', { mode: 'number' }).notNull().default(0),
    giftsSentScore: bigint('gifts_sent_score', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('rankings_user_period_unique_idx').on(t.userUid, t.periodKey),
    index('rankings_period_charm_idx').on(t.periodKey, t.charmScore),
  ]
);

// 21. Tasks (Daily / Weekly / Event)
export const tasks = pgTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  category: text('category').notNull().default('daily'), // 'daily' | 'weekly' | 'event'
  actionType: text('action_type').notNull(), // 'checkin' | 'voice_time' | 'send_gift' | 'post_moment' | 'play_game' | 'add_friend'
  targetCount: integer('target_count').notNull().default(1),
  rewardCoins: integer('reward_coins').notNull().default(100),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 22. Task Progress
export const taskProgress = pgTable(
  'task_progress',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    cycleKey: text('cycle_key').notNull(),
    progress: integer('progress').notNull().default(0),
    claimed: boolean('claimed').notNull().default(false),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('task_progress_unique_idx').on(t.userUid, t.taskId, t.cycleKey)]
);

// 23. Events (Live synced from /admin to Discover/Home)
export const events = pgTable('events', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  description: text('description').notNull().default(''),
  rules: text('rules').notNull().default(''),
  participationRequirement: text('participation_requirement').notNull().default('join'),
  bannerUrl: text('banner_url'),
  eventType: text('event_type').notNull().default('tournament'),
  rewardCoins: integer('reward_coins').notNull().default(0),
  rewardsJson: jsonb('rewards_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull().defaultNow(),
  status: text('status').notNull().default('live'), // 'draft' | 'upcoming' | 'live' | 'ended'
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 24. Event Participants
export const eventParticipants = pgTable(
  'event_participants',
  {
    id: serial('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    score: integer('score').notNull().default(0),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('event_participants_unique_idx').on(t.eventId, t.userUid)]
);

// 24b. Event Reward Claims (atomic duplicate-claim protection)
export const eventClaims = pgTable(
  'event_claims',
  {
    id: serial('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    rewardsGranted: jsonb('rewards_granted').$type<Array<Record<string, unknown>>>().notNull().default([]),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('event_claims_unique_idx').on(t.eventId, t.userUid)]
);

// 24c. Grand Offers (Super Admin managed special recharge/VIP/combo bundles)
export const grandOffers = pgTable(
  'grand_offers',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    description: text('description').notNull().default(''),
    offerType: text('offer_type').notNull().default('coins_vip_combo'),
    posterUrl: text('poster_url'),
    originalPriceInr: integer('original_price_inr').notNull().default(499),
    priceInr: integer('price_inr').notNull().default(199),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull().default(0),
    vipLevel: integer('vip_level').notNull().default(0),
    vipDays: integer('vip_days').notNull().default(0),
    extraRewards: jsonb('extra_rewards').$type<Array<Record<string, unknown>>>().notNull().default([]),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    purchaseLimit: integer('purchase_limit').notNull().default(1),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('grand_offers_active_sort_idx').on(t.active, t.sortOrder)]
);

// 25. Admin Users & 26. Roles Permissions
export const rolesPermissions = pgTable('roles_permissions', {
  role: text('role').primaryKey(), // 'super_admin' | 'admin' | 'moderator' | 'support_staff'
  label: text('label').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const adminUsers = pgTable('admin_users', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  role: text('role')
    .notNull()
    .references(() => rolesPermissions.role),
  assignedByUid: text('assigned_by_uid'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 26b. Granular Admin Permission Sets, Per-User Assignments & Audit History
export const adminPermissionSets = pgTable('admin_permission_sets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const adminUserPermissions = pgTable('admin_user_permissions', {
  userUid: text('user_uid')
    .primaryKey()
    .references(() => users.uid, { onDelete: 'cascade' }),
  customPermissions: jsonb('custom_permissions').$type<string[]>().notNull().default([]),
  permissionSetId: text('permission_set_id'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  grantedByUid: text('granted_by_uid'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const adminPermissionHistory = pgTable(
  'admin_permission_history',
  {
    id: serial('id').primaryKey(),
    targetUid: text('target_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    actorUid: text('actor_uid').notNull(),
    action: text('action').notNull(),
    previousPermissions: jsonb('previous_permissions').$type<string[]>().notNull().default([]),
    nextPermissions: jsonb('next_permissions').$type<string[]>().notNull().default([]),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('admin_perm_history_target_idx').on(t.targetUid),
    index('admin_perm_history_created_idx').on(t.createdAt),
  ]
);

// 27. Reports
export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    reporterUid: text('reporter_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(), // 'user' | 'room' | 'post' | 'message'
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details'),
    status: text('status').notNull().default('open'), // 'open' | 'resolved' | 'dismissed'
    resolvedByUid: text('resolved_by_uid'),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [index('reports_status_idx').on(t.status)]
);

// 28. Notifications & Announcements
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid'), // null = global announcement broadcast
    type: text('type').notNull().default('system'), // 'system' | 'payment' | 'vip' | 'gift' | 'friend' | 'event' | 'announcement'
    title: text('title').notNull(),
    body: text('body').notNull(),
    read: boolean('read').notNull().default(false),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('notifications_user_idx').on(t.userUid, t.read)]
);

// 29. Audit Logs (immutable record of every admin/financial/VIP action)
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_logs_actor_idx').on(t.actorUid),
    index('audit_logs_created_idx').on(t.createdAt),
  ]
);

// Platform Settings (Permanent UPI QR, Announcements banner, etc.)
export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Room Backgrounds (18-level progression + Admin-managed Shop items)
export const roomBackgrounds = pgTable('room_backgrounds', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  gradient: text('gradient').notNull(),
  imageUrl: text('image_url'),
  thumbnailUrl: text('thumbnail_url'),
  accent: text('accent').notNull(),
  ambiance: text('ambiance').notNull().default('indigo'),
  minRoomLevel: integer('min_room_level').notNull().default(1),
  priceCoins: bigint('price_coins', { mode: 'number' }).notNull().default(0),
  durationDays: integer('duration_days'), // null = permanent
  isFreeRoomReward: boolean('is_free_room_reward').notNull().default(true),
  isBranded: boolean('is_branded').notNull().default(false),
  isAnimated: boolean('is_animated').notNull().default(false),
  published: boolean('published').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// User Shop Inventory (rings, 3-day frames, entries)
export const userInventory = pgTable(
  'user_inventory',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    itemId: text('item_id').notNull(),
    category: text('category').notNull(),
    quantity: integer('quantity').notNull().default(1),
    purchasedAt: timestamp('purchased_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    cpUsesRemaining: integer('cp_uses_remaining').notNull().default(1),
    cpConsumedCount: integer('cp_consumed_count').notNull().default(0),
    lastCpRelationshipId: text('last_cp_relationship_id'),
    lastCpPartnerUid: text('last_cp_partner_uid'),
    lastCpUsedAt: timestamp('last_cp_used_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('user_inventory_unique_idx').on(t.userUid, t.itemId)]
);

// Authoritative Game Matches (Carrom / UNO / Laser Tag)
export const gameMatches = pgTable(
  'game_matches',
  {
    id: text('id').primaryKey(),
    gameType: text('game_type').notNull(), // 'carrom' | 'uno' | 'laser_tag'
    hostUid: text('host_uid').notNull(),
    status: text('status').notNull().default('lobby'), // 'lobby' | 'playing' | 'finished'
    winnerUid: text('winner_uid'),
    players: jsonb('players').$type<Array<{ uid: string; name: string; score: number }>>().notNull().default([]),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('game_matches_status_idx').on(t.status)]
);

// 30. CP Proposals & Active CP Relationships (Separate from Avatar Ring Shop)
export const cpProposals = pgTable(
  'cp_proposals',
  {
    id: text('id').primaryKey(),
    fromUid: text('from_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    toUid: text('to_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    ringNumber: integer('ring_number').notNull().default(1),
    ringName: text('ring_name').notNull().default('Couple Bond Ring'),
    ringItemId: text('ring_item_id'),
    note: text('note'),
    giftId: text('gift_id'),
    giftName: text('gift_name'),
    giftImageUrl: text('gift_image_url'),
    giftQuantity: integer('gift_quantity').notNull().default(0),
    giftReserved: boolean('gift_reserved').notNull().default(false),
    pairGuardCharm: integer('pair_guard_charm').notNull().default(0),
    chatMessageId: integer('chat_message_id'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    idempotencyKey: text('idempotency_key'),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired'
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('cp_proposals_from_idx').on(t.fromUid, t.status),
    index('cp_proposals_to_idx').on(t.toUid, t.status),
    uniqueIndex('cp_proposals_idempotency_uidx').on(t.idempotencyKey),
  ]
);

export const cpRelationships = pgTable(
  'cp_relationships',
  {
    id: text('id').primaryKey(),
    userAUid: text('user_a_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    userBUid: text('user_b_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    proposalId: text('proposal_id'),
    ringNumber: integer('ring_number').notNull().default(1),
    ringName: text('ring_name').notNull().default('Couple Bond Ring'),
    ringItemId: text('ring_item_id'),
    cpCharm: integer('cp_charm').notNull().default(0),
    soulRealmExp: bigint('soul_realm_exp', { mode: 'number' }).notNull().default(0),
    soulRealmLevel: integer('soul_realm_level').notNull().default(1),
    islandTheme: text('island_theme').notNull().default('celestial_meadow'),
    equippedPetId: text('equipped_pet_id'),
    equippedDecorIds: jsonb('equipped_decor_ids').$type<string[]>().notNull().default([]),
    lastDailyCheckinAt: timestamp('last_daily_checkin_at', { withTimezone: true }),
    checkinStreak: integer('checkin_streak').notNull().default(0),
    loveTreeLevel: integer('love_tree_level').notNull().default(1),
    loveTreeWaterCount: integer('love_tree_water_count').notNull().default(0),
    lastTreeWateredAt: timestamp('last_tree_watered_at', { withTimezone: true }),
    petLevel: integer('pet_level').notNull().default(1),
    petExp: integer('pet_exp').notNull().default(0),
    petHappiness: integer('pet_happiness').notNull().default(100),
    petFeedCount: integer('pet_feed_count').notNull().default(0),
    lastPetFedAt: timestamp('last_pet_fed_at', { withTimezone: true }),
    status: text('status').notNull().default('active'), // 'active' | 'ended'
    endedByUid: text('ended_by_uid'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => [
    index('cp_rel_a_status_idx').on(t.userAUid, t.status),
    index('cp_rel_b_status_idx').on(t.userBUid, t.status),
    uniqueIndex('cp_rel_proposal_unique_idx').on(t.proposalId),
  ]
);

// 31. Admin-Managed Shop Items (Rings, Frames, Entry Effects, Seat FX, Room Themes)
export const shopItems = pgTable(
  'shop_items',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(), // 'ring' | 'frame' | 'bubble' | 'entry' | 'seat-fx' | 'room-theme'
    description: text('description').notNull().default(''),
    priceCoins: bigint('price_coins', { mode: 'number' }).notNull().default(100000),
    durationDays: integer('duration_days'), // null = permanent
    imageUrl: text('image_url'),
    previewColor: text('preview_color').notNull().default('#38BDF8'),
    ringNumber: integer('ring_number'),
    seatFrameNumber: integer('seat_frame_number'),
    styleVariant: text('style_variant'),
    distributionChannels: jsonb('distribution_channels')
      .$type<{
        coinPurchase: boolean;
        giftSend: boolean;
        eventReward: boolean;
        freeAdminReward: boolean;
      }>()
      .notNull()
      .default({
        giftSend: false,
        eventReward: false,
        coinPurchase: true,
        freeAdminReward: false,
      }),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('shop_items_category_idx').on(t.category),
    index('shop_items_active_idx').on(t.active),
  ]
);

// 32. Granular & Complete User Bans (Complete ID, Microphone, Voice Seat, Chat)
export const userBans = pgTable(
  'user_bans',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    banType: text('ban_type').notNull(), // 'complete' | 'mic' | 'seat' | 'chat'
    durationDays: integer('duration_days'), // null = permanent
    expiresAt: timestamp('expires_at', { withTimezone: true }), // null = permanent
    reason: text('reason').notNull().default('Policy violation'),
    bannedByUid: text('banned_by_uid').notNull(),
    active: boolean('active').notNull().default(true),
    revokedByUid: text('revoked_by_uid'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('user_bans_uid_active_idx').on(t.userUid, t.active),
    index('user_bans_type_idx').on(t.banType),
  ]
);

// 33. Verified Friend Invite Referrals (+25,000 Coins each)
export const referrals = pgTable(
  'referrals',
  {
    id: serial('id').primaryKey(),
    inviterUid: text('inviter_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    invitedUid: text('invited_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    inviteCode: text('invite_code').notNull(),
    rewardCoins: integer('reward_coins').notNull().default(25000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('referrals_invited_unique_idx').on(t.invitedUid),
    index('referrals_inviter_idx').on(t.inviterUid),
  ]
);

// 34. Coin Withdrawal Requests & Admin Banking Review
export const withdrawalRequests = pgTable(
  'withdrawal_requests',
  {
    id: serial('id').primaryKey(),
    requestId: text('request_id').notNull().unique(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull(),
    inrAmount: integer('inr_amount').notNull(),
    accountHolderName: text('account_holder_name').notNull(),
    payoutMethod: text('payout_method').notNull().default('upi'), // 'upi' | 'bank'
    upiOrBankDetails: text('upi_or_bank_details').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'completed' | 'rejected'
    reviewNote: text('review_note'),
    reviewedByUid: text('reviewed_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  },
  (t) => [
    index('withdrawal_requests_user_idx').on(t.userUid),
    index('withdrawal_requests_status_idx').on(t.status),
  ]
);

// 35. Relationship Tags & Lv.1–Lv.10 Charm Progression (Bro, Sister, Soulmate, CP Partner, Confident)
export const relationshipTags = pgTable(
  'relationship_tags',
  {
    id: text('id').primaryKey(),
    userAUid: text('user_a_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    userBUid: text('user_b_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    tagType: text('tag_type').notNull(), // 'bro' | 'bestie' | 'sister' | 'soulmate' | 'lover' | 'cp_partner' | 'confident'
    charmScore: bigint('charm_score', { mode: 'number' }).notNull().default(0),
    level: integer('level').notNull().default(1),
    status: text('status').notNull().default('active'), // 'pending' | 'active' | 'ended' | 'rejected'
    tokenItemId: text('token_item_id'),
    tokenCoinValue: integer('token_coin_value').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    requestedByUid: text('requested_by_uid').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('relationship_tags_a_idx').on(t.userAUid, t.status),
    index('relationship_tags_b_idx').on(t.userBUid, t.status),
  ]
);

// 36. Crash & Runtime Telemetry Reports (Web & Android)
export const crashReports = pgTable(
  'crash_reports',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid'),
    platform: text('platform').notNull().default('web'), // 'web' | 'android'
    appVersion: text('app_version').notNull().default('1.0.0'),
    source: text('source').notNull().default('error_boundary'),
    message: text('message').notNull(),
    stack: text('stack'),
    url: text('url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('crash_reports_created_idx').on(t.createdAt),
    index('crash_reports_platform_idx').on(t.platform),
  ]
);

// 37. Persistent Media Assets (images & short clips uploaded by users)
export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  byteSize: integer('byte_size').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 38. Profile Video Animations Catalog (Admin-managed & gift-linked)
export const profileAnimations = pgTable(
  'profile_animations',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    videoUrl: text('video_url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    linkedGiftId: text('linked_gift_id'),
    durationDays: integer('duration_days'), // null = permanent
    category: text('category').notNull().default('premium'),
    active: boolean('active').notNull().default(true),
    createdByUid: text('created_by_uid').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('profile_anims_active_idx').on(t.active),
    index('profile_anims_gift_idx').on(t.linkedGiftId),
  ]
);

// 39. Unlocked User Profile Video Animations
export const userProfileAnimations = pgTable(
  'user_profile_animations',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    animationId: text('animation_id')
      .notNull()
      .references(() => profileAnimations.id, { onDelete: 'cascade' }),
    sourceGiftId: text('source_gift_id'),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
  },
  (t) => [
    uniqueIndex('user_profile_anims_uid_anim_idx').on(t.userUid, t.animationId),
    index('user_profile_anims_uid_idx').on(t.userUid),
  ]
);

// 40. User Joined Voice Rooms History
export const userJoinedRooms = pgTable(
  'user_joined_rooms',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    roomId: text('room_id').notNull(),
    lastJoinedAt: timestamp('last_joined_at', { withTimezone: true }).notNull().defaultNow(),
    joinCount: integer('join_count').notNull().default(1),
  },
  (t) => [
    uniqueIndex('user_joined_rooms_uid_room_idx').on(t.userUid, t.roomId),
    index('user_joined_rooms_uid_idx').on(t.userUid),
  ]
);

// 41. Admin-Managed Stickers & Emotes Catalog
export const emotesCatalog = pgTable(
  'emotes_catalog',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull().default('emote'), // 'emote' | 'sticker'
    name: text('name').notNull(),
    imageUrl: text('image_url').notNull(),
    motion: text('motion').notNull().default('bounce'),
    emoteNumber: integer('emote_number'),
    sortOrder: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('emotes_catalog_kind_idx').on(t.kind, t.active)]
);

// 42. Admin Ring Distribution Records (Event Rewards, Gifts & Free Admin Rewards)
export const ringDistributions = pgTable(
  'ring_distributions',
  {
    id: text('id').primaryKey(),
    ringItemId: text('ring_item_id').notNull(),
    ringName: text('ring_name').notNull(),
    ringNumber: integer('ring_number').notNull(),
    recipientUid: text('recipient_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    recipientPublicId: text('recipient_public_id').notNull().default(''),
    channel: text('channel').notNull(), // 'gift_send' | 'event_reward' | 'free_admin_reward'
    eventId: text('event_id'),
    eventTitle: text('event_title'),
    validityKey: text('validity_key'),
    validityDays: integer('validity_days'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    equippedImmediately: boolean('equipped_immediately').notNull().default(false),
    equippedOnSend: boolean('equipped_on_send').notNull().default(false),
    coinsDeducted: integer('coins_deducted').notNull().default(0),
    status: text('status').notNull().default('active'), // 'active' | 'revoked' | 'expired'
    note: text('note'),
    distributedByUid: text('distributed_by_uid'),
    distributedByName: text('distributed_by_name'),
    sentByUid: text('sent_by_uid').notNull().default('system'),
    sentByName: text('sent_by_name').notNull().default('Admin'),
    revokedByUid: text('revoked_by_uid'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('ring_dist_recipient_idx').on(t.recipientUid, t.status),
    index('ring_dist_ring_idx').on(t.ringItemId),
    index('ring_dist_created_idx').on(t.createdAt),
  ]
);

// 43. Personal Per-Viewer Nicknames (never alters target user's global displayName)
export const userNicknames = pgTable(
  'user_nicknames',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    targetUid: text('target_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    nickname: text('nickname').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_nicknames_owner_target_idx').on(t.ownerUid, t.targetUid),
    index('user_nicknames_owner_idx').on(t.ownerUid),
  ]
);

// 44. User Uploaded Personal Music Library Tracks (playable across Voice Rooms)
export const userMusicTracks = pgTable(
  'user_music_tracks',
  {
    id: text('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    artist: text('artist'),
    audioUrl: text('audio_url').notNull(),
    durationSec: integer('duration_sec'),
    fileSizeBytes: integer('file_size_bytes'),
    mimeType: text('mime_type'),
    permissionConfirmed: boolean('permission_confirmed').notNull().default(false),
    enabled: boolean('enabled').notNull().default(true),
    isAdminLibrary: boolean('is_admin_library').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_music_tracks_owner_idx').on(t.ownerUid, t.createdAt)]
);

// 45. Authorized Guard Relationship Removals (excludes removed guard links from Guard rankings)
export const guardRemovals = pgTable(
  'guard_removals',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    guardUid: text('guard_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    removedByUid: text('removed_by_uid').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('guard_removals_owner_guard_idx').on(t.ownerUid, t.guardUid),
    index('guard_removals_owner_idx').on(t.ownerUid),
  ]
);

// 46. Advanced VIP 1-18 Level Benefit Configuration (Admin-managed & auto-synced)
export const vipLevelConfigs = pgTable('vip_level_configs', {
  level: integer('level').primaryKey(), // 1..20
  title: text('title').notNull().default(''),
  nameColor: text('name_color').notNull().default('#FDE68A'),
  shiningEffect: text('shining_effect').notNull().default('none'), // 'none' | 'gold-shimmer' | 'cyan-pulse' | 'royal-prism' | 'crimson-aura'
  frameAssetUrl: text('frame_asset_url'),
  exclusiveGiftIds: jsonb('exclusive_gift_ids').$type<string[]>().notNull().default([]),
  exclusiveGiftAssetUrl: text('exclusive_gift_asset_url'),
  chatBubbleStyle: text('chat_bubble_style').notNull().default('default'),
  chatBubbleUrl: text('chat_bubble_url'),
  roomChatBubbleStyle: text('room_chat_bubble_style').notNull().default('default'),
  roomChatBubbleUrl: text('room_chat_bubble_url'),
  privateChatBubbleStyle: text('private_chat_bubble_style').notNull().default('default'),
  privateChatBubbleUrl: text('private_chat_bubble_url'),
  roomEntryEffectId: text('room_entry_effect_id'),
  badgeUrl: text('badge_url'),
  entryAnimationUrl: text('entry_animation_url'),
  profileDecorationUrl: text('profile_decoration_url'),
  featureUnlocks: jsonb('feature_unlocks').$type<Record<string, boolean>>().notNull().default({}),
  bonusCoins: bigint('bonus_coins', { mode: 'number' }).notNull().default(0),
  bonusCadence: text('bonus_cadence').notNull().default('once'), // 'once' | 'daily' | 'weekly' | 'monthly'
  validityDays: integer('validity_days'),
  privileges: jsonb('privileges').$type<string[]>().notNull().default([]),
  enabled: boolean('enabled').notNull().default(true),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 47. Idempotent VIP Bonus Coin Claims (prevents duplicate VIP bonus awards)
export const vipBonusClaims = pgTable(
  'vip_bonus_claims',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    vipLevel: integer('vip_level').notNull(),
    claimKey: text('claim_key').notNull(),
    coinsAwarded: bigint('coins_awarded', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('vip_bonus_claims_user_key_idx').on(t.userUid, t.claimKey),
    index('vip_bonus_claims_user_idx').on(t.userUid),
  ]
);

// 48. User Music Favorites (for Voice Room Song Picker "Favorite" tab)
export const userMusicFavorites = pgTable(
  'user_music_favorites',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => userMusicTracks.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_music_favorites_user_track_idx').on(t.userUid, t.trackId),
    index('user_music_favorites_user_idx').on(t.userUid),
  ]
);

// 49. User Recently Ordered/Played Music (for Voice Room Song Picker "Recent" tab)
export const userMusicRecents = pgTable(
  'user_music_recents',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => userMusicTracks.id, { onDelete: 'cascade' }),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_music_recents_user_track_idx').on(t.userUid, t.trackId),
    index('user_music_recents_user_played_idx').on(t.userUid, t.playedAt),
  ]
);

// 50. Families (Unique 6-digit Family ID, Lv.1–Lv.20, Treasury, Barrier, Weekly Activity)
export const families = pgTable(
  'families',
  {
    id: text('id').primaryKey(),
    familyCode: text('family_code').notNull().unique(), // Unique 6-digit Family ID (e.g. 100001..999999)
    name: text('name').notNull(),
    sign: text('sign').notNull().default('OGFAM'), // Custom Family Sign badge text (up to 8 chars)
    logoUrl: text('logo_url'),
    frameId: text('frame_id').notNull().default('royal_blue_shield'),
    decorationId: text('decoration_id').notNull().default('gold_sovereign_wings'),
    intro: text('intro').notNull().default('Welcome to our OG VELOCITY Family!'),
    announcement: text('announcement').notNull().default('Stay active daily, complete Gacha & protect our Family barriers!'),
    leaderUid: text('leader_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    level: integer('level').notNull().default(1), // 1..20 (Lv.4 = 80 members)
    totalActivity: bigint('total_activity', { mode: 'number' }).notNull().default(0),
    weeklyActivity: bigint('weekly_activity', { mode: 'number' }).notNull().default(0),
    weekKey: text('week_key').notNull().default('2026-W50'),
    treasuryFunds: bigint('treasury_funds', { mode: 'number' }).notNull().default(0),
    weeklyDonations: bigint('weekly_donations', { mode: 'number' }).notNull().default(0),
    lifetimeDonations: bigint('lifetime_donations', { mode: 'number' }).notNull().default(0),
    barrierCount: integer('barrier_count').notNull().default(100),
    protectionPoints: bigint('protection_points', { mode: 'number' }).notNull().default(200),
    freeToJoin: boolean('free_to_join').notNull().default(true),
    approvalRequired: boolean('approval_required').notNull().default(false),
    memberPermissions: jsonb('member_permissions')
      .$type<{
        allowMemberInvite: boolean;
        allowElderApprove: boolean;
        allowElderMute: boolean;
        allowMemberChallenge: boolean;
      }>()
      .notNull()
      .default({
        allowElderMute: true,
        allowElderApprove: true,
        allowMemberInvite: true,
        allowMemberChallenge: false,
      }),
    status: text('status').notNull().default('active'), // 'active' | 'suspended'
    suspendedReason: text('suspended_reason'),
    lastChallengeAt: timestamp('last_challenge_at', { withTimezone: true }),
    dailyChallengesUsed: integer('daily_challenges_used').notNull().default(0),
    challengeDayKey: text('challenge_day_key').notNull().default(''),
    customTitle: text('custom_title'),
    familyVoiceRoomId: text('family_voice_room_id'),
    claimedLevelRewards: jsonb('claimed_level_rewards').$type<number[]>().notNull().default([1]),
    unlockedDecorations: jsonb('unlocked_decorations').$type<string[]>().notNull().default([]),
    unlockedGachaTiers: jsonb('unlocked_gacha_tiers').$type<string[]>().notNull().default(['medium']),
    suspendedFeatures: jsonb('suspended_features').$type<string[]>().notNull().default([]),
    lastMaintenanceDayKey: text('last_maintenance_day_key').notNull().default(''),
    weeklyJoinedCount: integer('weekly_joined_count').notNull().default(0),
    weeklyExitedCount: integer('weekly_exited_count').notNull().default(0),
    totalJoinedCount: integer('total_joined_count').notNull().default(1),
    totalExitedCount: integer('total_exited_count').notNull().default(0),
    requiredCharm: integer('required_charm').notNull().default(0),
    allowStealAccess: boolean('allow_steal_access').notNull().default(true),
    signTier: integer('sign_tier').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('families_code_unique_idx').on(t.familyCode),
    index('families_weekly_activity_idx').on(t.weeklyActivity),
    index('families_total_activity_idx').on(t.totalActivity),
    index('families_status_idx').on(t.status),
  ]
);

// 51. Family Members (strict 1-family-per-user via unique index on userUid)
export const familyMembers = pgTable(
  'family_members',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'), // 'leader' | 'deputy_leader' | 'elder' | 'member'
    weeklyGoldDonated: bigint('weekly_gold_donated', { mode: 'number' }).notNull().default(0),
    lifetimeGoldDonated: bigint('lifetime_gold_donated', { mode: 'number' }).notNull().default(0),
    weeklyActivityDonated: bigint('weekly_activity_donated', { mode: 'number' }).notNull().default(0),
    lifetimeActivityDonated: bigint('lifetime_activity_donated', { mode: 'number' }).notNull().default(0),
    gachaCards: integer('gacha_cards').notNull().default(3),
    protectionContributed: integer('protection_contributed').notNull().default(0),
    dailyGiftActiveness: integer('daily_gift_activeness').notNull().default(0),
    giftActivenessDayKey: text('gift_activeness_day_key').notNull().default(''),
    stealAttempts: integer('steal_attempts').notNull().default(10),
    lastCheerAt: timestamp('last_cheer_at', { withTimezone: true }),
    isChatMuted: boolean('is_chat_muted').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('family_members_user_unique_idx').on(t.userUid),
    uniqueIndex('family_members_family_user_idx').on(t.familyId, t.userUid),
    index('family_members_family_role_idx').on(t.familyId, t.role),
  ]
);

// 52. Family Membership Applications & Invitations
export const familyApplications = pgTable(
  'family_applications',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    applicantUid: text('applicant_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    invitedByUid: text('invited_by_uid'),
    type: text('type').notNull().default('application'), // 'application' | 'invite'
    message: text('message').notNull().default('I would love to join your Family!'),
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'rejected'
    reviewedByUid: text('reviewed_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_apps_family_status_idx').on(t.familyId, t.status),
    index('family_apps_applicant_idx').on(t.applicantUid, t.status),
  ]
);

// 53. Family Group Chat Messages (text, images, emojis, animated emotes, gifts, system events)
export const familyMessages = pgTable(
  'family_messages',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    senderUid: text('sender_uid').notNull(),
    senderName: text('sender_name').notNull(),
    senderAvatar: text('sender_avatar'),
    senderRole: text('sender_role').notNull().default('member'),
    senderVipLevel: integer('sender_vip_level').notNull().default(0),
    kind: text('kind').notNull().default('text'), // 'text' | 'image' | 'emote' | 'gift' | 'system'
    body: text('body').notNull(),
    imageUrl: text('image_url'),
    emoteId: text('emote_id'),
    giftData: jsonb('gift_data').$type<{
      senderUid: string;
      senderName: string;
      receiverUid: string;
      receiverName: string;
      giftId: string;
      giftName: string;
      giftIcon: string;
      quantity: number;
      goldReward: number;
      charmReward: number;
    }>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('family_messages_family_created_idx').on(t.familyId, t.createdAt)]
);

// 54. Family Treasury Donations (78,000 coins -> 3,900 activity default)
export const familyDonations = pgTable(
  'family_donations',
  {
    id: serial('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    coinsDonated: bigint('coins_donated', { mode: 'number' }).notNull(),
    activityGenerated: bigint('activity_generated', { mode: 'number' }).notNull(),
    treasuryAdded: bigint('treasury_added', { mode: 'number' }).notNull(),
    gachaCardsAwarded: integer('gacha_cards_awarded').notNull().default(0),
    protectionAwarded: integer('protection_awarded').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_donations_family_created_idx').on(t.familyId, t.createdAt),
    index('family_donations_user_idx').on(t.userUid, t.createdAt),
  ]
);

// 55. Family Daily Tasks & Milestones (resets daily at 00:00 IST)
export const familyTaskProgress = pgTable(
  'family_task_progress',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(), // IST YYYY-MM-DD (resets at 00:00 IST)
    activityToday: integer('activity_today').notNull().default(0),
    fundContributedToday: bigint('fund_contributed_today', { mode: 'number' }).notNull().default(0),
    taskCounts: jsonb('task_counts')
      .$type<{
        got_luck: number;
        gacha_expert: number;
        send_gifts: number;
        love_family: number;
        family_hope: number;
        daily_checkin: number;
        voice_room: number;
      }>()
      .notNull()
      .default({
        got_luck: 0,
        send_gifts: 0,
        voice_room: 0,
        family_hope: 0,
        love_family: 0,
        gacha_expert: 0,
        daily_checkin: 0,
      }),
    claimedTasks: jsonb('claimed_tasks').$type<string[]>().notNull().default([]),
    claimedMilestones: jsonb('claimed_milestones').$type<number[]>().notNull().default([]), // [20, 60, 100]
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('family_task_progress_user_day_idx').on(t.userUid, t.dayKey),
    index('family_task_progress_family_day_idx').on(t.familyId, t.dayKey),
  ]
);

// 56. Weekly Activity Chest Reward Claims (Silver, Emerald, Diamond, Royal, Legendary)
export const familyRewardClaims = pgTable(
  'family_reward_claims',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    weekKey: text('week_key').notNull(),
    chestTier: text('chest_tier').notNull(), // 'silver' | 'emerald' | 'diamond' | 'royal' | 'legendary'
    rewardSummary: jsonb('reward_summary')
      .$type<{
        gachaCards: number;
        protectionPoints: number;
        activityBonus: number;
        badgeLabel: string;
      }>()
      .notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('family_reward_claims_unique_idx').on(t.familyId, t.userUid, t.weekKey, t.chestTier),
    index('family_reward_claims_user_week_idx').on(t.userUid, t.weekKey),
  ]
);

// 57. Family Gacha Machine Roll History
export const familyGachaLogs = pgTable(
  'family_gacha_logs',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    rollCount: integer('roll_count').notNull().default(1),
    rewards: jsonb('rewards')
      .$type<
        Array<{
          id: string;
          name: string;
          rarity: string;
          type: 'activity' | 'barrier' | 'protection' | 'badge' | 'frame' | 'honour';
          amount: number;
          color: string;
        }>
      >()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('family_gacha_logs_family_idx').on(t.familyId, t.createdAt)]
);

// 58. Family-vs-Family Barrier Challenges
export const familyChallenges = pgTable(
  'family_challenges',
  {
    id: serial('id').primaryKey(),
    attackerFamilyId: text('attacker_family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    attackerFamilyName: text('attacker_family_name').notNull(),
    defenderFamilyId: text('defender_family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    defenderFamilyName: text('defender_family_name').notNull(),
    initiatedByUid: text('initiated_by_uid').notNull(),
    initiatedByName: text('initiated_by_name').notNull(),
    barrierDamage: integer('barrier_damage').notNull().default(0),
    protectionPointsWon: integer('protection_points_won').notNull().default(0),
    activityWon: integer('activity_won').notNull().default(0),
    result: text('result').notNull().default('victory'), // 'victory' | 'defended'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_challenges_attacker_idx').on(t.attackerFamilyId, t.createdAt),
    index('family_challenges_defender_idx').on(t.defenderFamilyId, t.createdAt),
  ]
);

// 59. Family News & World News Feed
export const familyNews = pgTable(
  'family_news',
  {
    id: serial('id').primaryKey(),
    scope: text('scope').notNull().default('both'), // 'world' | 'family' | 'both'
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    familyName: text('family_name').notNull(),
    familyCode: text('family_code').notNull(),
    actorUid: text('actor_uid'),
    actorName: text('actor_name'),
    eventType: text('event_type').notNull(), // 'level_up' | 'family_created' | 'member_joined' | 'major_donation' | 'chest_claimed' | 'challenge_result' | 'barrier_event' | 'ranking_achievement'
    title: text('title').notNull(),
    body: text('body').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_news_scope_created_idx').on(t.scope, t.createdAt),
    index('family_news_family_created_idx').on(t.familyId, t.createdAt),
  ]
);

// 60. Family Badges, Shields, Stationary Frames & Decorations (Admin-Configurable)
export const familyDecorations = pgTable(
  'family_decorations',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull().default('frame'), // 'frame' | 'badge' | 'shield' | 'decoration'
    unlockLevel: integer('unlock_level').notNull().default(1),
    previewColor: text('preview_color').notNull().default('#38BDF8'),
    secondaryColor: text('secondary_color').notNull().default('#F59E0B'),
    svgPreset: text('svg_preset').notNull().default('royal_shield'),
    imageUrl: text('image_url'),
    isStationary: boolean('is_stationary').notNull().default(true),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('family_decorations_cat_idx').on(t.category, t.unlockLevel)]
);

// 61. Family System Configuration (Super Admin Configurable Levels 1-20, Chests, Rates, Gacha)
export const familySystemConfig = pgTable('family_system_config', {
  id: text('id').primaryKey(), // 'default'
  coinsPerActivity: integer('coins_per_activity').notNull().default(20), // 78,000 coins = 3,900 activity
  levelConfigs: jsonb('level_configs')
    .$type<
      Array<{
        level: number;
        title: string;
        xpRequired: number;
        maxMembers: number;
        unlockedFrameId: string;
        unlockedDecorationId: string;
        perks: string[];
      }>
    >()
    .notNull()
    .default([]),
  chestConfigs: jsonb('chest_configs')
    .$type<
      Array<{
        tier: 'silver' | 'emerald' | 'diamond' | 'royal' | 'legendary';
        label: string;
        activityRequired: number;
        gachaCards: number;
        protectionPoints: number;
        activityBonus: number;
        badgeLabel: string;
      }>
    >()
    .notNull()
    .default([]),
  taskConfigs: jsonb('task_configs')
    .$type<
      Array<{
        id: string;
        title: string;
        subtitle: string;
        target: number;
        activityReward: number;
        gachaCardsReward: number;
        protectionReward: number;
      }>
    >()
    .notNull()
    .default([]),
  gachaPool: jsonb('gacha_pool')
    .$type<
      Array<{
        id: string;
        name: string;
        rarity: 'Common' | 'Rare' | 'Epic' | 'Royal' | 'Legendary';
        type: 'activity' | 'barrier' | 'protection' | 'badge' | 'frame' | 'honour';
        amount: number;
        probabilityPercent: number;
        color: string;
      }>
    >()
    .notNull()
    .default([]),
  challengeCooldownSec: integer('challenge_cooldown_sec').notNull().default(180),
  dailyChallengeLimit: integer('daily_challenge_limit').notNull().default(5),
  extendedConfig: jsonb('extended_config').$type<Record<string, unknown>>().notNull().default({}),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 62. Family Reports & Moderation Log
export const familyReports = pgTable(
  'family_reports',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    reporterUid: text('reporter_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    targetUid: text('target_uid'),
    messageId: integer('message_id'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('open'), // 'open' | 'resolved' | 'dismissed'
    reviewedByUid: text('reviewed_by_uid'),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('family_reports_status_idx').on(t.status, t.createdAt)]
);

// 63. Family Chests (Normal, Advanced, Rare, Super with 7-day Expiration & Leader Bag Return)
export const familyChests = pgTable(
  'family_chests',
  {
    id: text('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    chestType: text('chest_type').notNull(), // 'normal' | 'advanced' | 'rare' | 'super'
    source: text('source').notNull().default('weekly'), // 'weekly' | 'level_up' | 'purchased' | 'gacha' | 'admin'
    sourceRef: text('source_ref'),
    status: text('status').notNull().default('ready'), // 'ready' | 'distributed' | 'expired'
    totalSlots: integer('total_slots').notNull().default(10),
    claimedSlots: integer('claimed_slots').notNull().default(0),
    rewardPerSlot: jsonb('reward_per_slot')
      .$type<{
        gachaCards: number;
        activityBonus: number;
        barrierPoints: number;
        label: string;
      }>()
      .notNull(),
    distributedByUid: text('distributed_by_uid'),
    distributedAt: timestamp('distributed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    returnedToLeaderAt: timestamp('returned_to_leader_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_chests_family_status_idx').on(t.familyId, t.status),
    index('family_chests_expires_idx').on(t.status, t.expiresAt),
  ]
);

// 64. Family Chest Atomic Claims (1 claim per member per chest)
export const familyChestClaims = pgTable(
  'family_chest_claims',
  {
    id: serial('id').primaryKey(),
    chestId: text('chest_id')
      .notNull()
      .references(() => familyChests.id, { onDelete: 'cascade' }),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    rewardSummary: jsonb('reward_summary')
      .$type<{
        gachaCards: number;
        activityBonus: number;
        barrierPoints: number;
        label: string;
      }>()
      .notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('family_chest_claims_unique_idx').on(t.chestId, t.userUid),
    index('family_chest_claims_family_idx').on(t.familyId, t.userUid),
  ]
);

// 65. Weekly Activity Archives (Preserved before every weekly reset)
export const familyWeeklyArchives = pgTable(
  'family_weekly_archives',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    weekKey: text('week_key').notNull(),
    weeklyActivity: bigint('weekly_activity', { mode: 'number' }).notNull().default(0),
    weeklyDonations: bigint('weekly_donations', { mode: 'number' }).notNull().default(0),
    weeklyJoined: integer('weekly_joined').notNull().default(0),
    weeklyExited: integer('weekly_exited').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('family_weekly_archives_unique_idx').on(t.familyId, t.weekKey)]
);

// 66. Daily 02:00 AM Family Maintenance Deduction Logs (Idempotent per family/day/feature)
export const familyMaintenanceLogs = pgTable(
  'family_maintenance_logs',
  {
    id: serial('id').primaryKey(),
    familyId: text('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(),
    featureKey: text('feature_key').notNull(), // 'medium_gacha' | 'advanced_gacha' | 'super_gacha' | 'voice_room'
    costFunds: integer('cost_funds').notNull(),
    status: text('status').notNull().default('deducted'), // 'deducted' | 'suspended'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('family_maintenance_logs_unique_idx').on(t.familyId, t.dayKey, t.featureKey),
    index('family_maintenance_logs_family_idx').on(t.familyId, t.createdAt),
  ]
);

// 67. Super Admin Managed Chests (Customizable Cover, Closed/Opened Graphics, Animations, Multi-Reward Drop Table)
export interface ManagedChestRewardEntry {
  id: string;
  rewardType:
    | 'profile_frame'
    | 'animated_frame'
    | 'ring'
    | 'animated_ring'
    | 'gift'
    | 'animated_gift'
    | 'coins'
    | 'other_chest'
    | 'vip_reward'
    | 'exclusive_item'
    | 'custom_reward';
  label: string;
  itemId?: string | null;
  imageUrl?: string | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  quantity: number;
  probabilityPercent: number;
  validityDays?: number | null; // null = permanent
  nestedChestId?: string | null;
  vipDays?: number | null;
  vipLevel?: number | null;
  coinsAmount?: number | null;
  customMeta?: string | null;
}

export interface ManagedChestClaimRequirements {
  minLevel?: number;
  minVipLevel?: number;
  minFamilyLevel?: number;
  requireFamilyMember?: boolean;
  maxClaimsPerUser?: number; // 0 or null = unlimited
  cooldownHours?: number; // 0 = no cooldown
  startsAt?: string | null;
  endsAt?: string | null;
}

export const managedChests = pgTable(
  'managed_chests',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('global'), // 'global' | 'family' | 'event' | 'vip'
    coverImageUrl: text('cover_image_url'),
    closedImageUrl: text('closed_image_url').notNull(),
    openedImageUrl: text('opened_image_url').notNull(),
    openingAnimationUrl: text('opening_animation_url'),
    openingAnimationStyle: text('opening_animation_style').notNull().default('gold_burst'), // 'gold_burst' | 'neon_vortex' | 'royal_beam' | 'crystal_shatter'
    rewards: jsonb('rewards').$type<ManagedChestRewardEntry[]>().notNull().default([]),
    claimRequirements: jsonb('claim_requirements').$type<ManagedChestClaimRequirements>().notNull().default({}),
    enabled: boolean('enabled').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdByUid: text('created_by_uid'),
    updatedByUid: text('updated_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('managed_chests_enabled_sort_idx').on(t.enabled, t.sortOrder),
    index('managed_chests_category_idx').on(t.category),
  ]
);

// 68. Super Admin Managed Chest Claim History (Atomic + Idempotent)
export const managedChestClaims = pgTable(
  'managed_chest_claims',
  {
    id: serial('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    chestId: text('chest_id')
      .notNull()
      .references(() => managedChests.id, { onDelete: 'cascade' }),
    chestName: text('chest_name').notNull().default(''),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    rewardId: text('reward_id').notNull(),
    rewardType: text('reward_type').notNull(),
    rewardLabel: text('reward_label').notNull(),
    rewardRarity: text('reward_rarity').notNull().default('rare'),
    rewardQuantity: integer('reward_quantity').notNull().default(1),
    rewardPayload: jsonb('reward_payload').$type<Record<string, unknown>>().notNull().default({}),
    recursionDepth: integer('recursion_depth').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('managed_chest_claims_chest_idx').on(t.chestId, t.createdAt),
    index('managed_chest_claims_user_idx').on(t.userUid, t.chestId, t.createdAt),
  ]
);

// 69. Super Admin Managed Gacha Machines
export interface ManagedGachaRewardEntry {
  id: string;
  rewardType:
    | 'frame'
    | 'live_frame'
    | 'ring'
    | 'gift'
    | 'coins'
    | 'chest'
    | 'vip_item'
    | 'rare_item'
    | 'legendary_item'
    | 'custom_reward';
  name: string;
  itemId?: string | null;
  imageUrl?: string | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
  quantity: number;
  probabilityPercent: number;
  durationDays?: number | null; // null = permanent
  coinsAmount?: number | null;
  chestId?: string | null;
  vipDays?: number | null;
  color?: string | null;
}

export const managedGachas = pgTable(
  'managed_gachas',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    coverImageUrl: text('cover_image_url'),
    openingAnimationUrl: text('opening_animation_url'),
    openingAnimationStyle: text('opening_animation_style').notNull().default('crystal_orb'), // 'crystal_orb' | 'cosmic_spin' | 'royal_burst' | 'golden_vortex'
    costCurrency: text('cost_currency').notNull().default('coins'), // 'gacha_cards' | 'coins'
    costPerSpin: integer('cost_per_spin').notNull().default(5000),
    multiSpinOptions: jsonb('multi_spin_options').$type<number[]>().notNull().default([1, 5, 10]),
    multiSpinDiscountPercent: integer('multi_spin_discount_percent').notNull().default(0),
    freeDailyAttempts: integer('free_daily_attempts').notNull().default(1),
    dailySpinLimit: integer('daily_spin_limit').notNull().default(50),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    enabled: boolean('enabled').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    rewards: jsonb('rewards').$type<ManagedGachaRewardEntry[]>().notNull().default([]),
    createdByUid: text('created_by_uid'),
    updatedByUid: text('updated_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('managed_gachas_enabled_sort_idx').on(t.enabled, t.sortOrder),
  ]
);

// 70. Super Admin Managed Gacha Spin & Reward Distribution Ledger (Non-Withdrawable Virtual Items Only)
export const managedGachaSpins = pgTable(
  'managed_gacha_spins',
  {
    id: serial('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    gachaId: text('gacha_id')
      .notNull()
      .references(() => managedGachas.id, { onDelete: 'cascade' }),
    gachaName: text('gacha_name').notNull().default(''),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(),
    spinCount: integer('spin_count').notNull().default(1),
    usedFreeAttempt: boolean('used_free_attempt').notNull().default(false),
    costCurrency: text('cost_currency').notNull().default('coins'),
    totalCost: bigint('total_cost', { mode: 'number' }).notNull().default(0),
    rewards: jsonb('rewards').$type<Array<Record<string, unknown>>>().notNull().default([]),
    probabilitySnapshot: jsonb('probability_snapshot').$type<Array<{ id: string; name: string; probabilityPercent: number }>>().notNull().default([]),
    nonWithdrawable: boolean('non_withdrawable').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('managed_gacha_spins_gacha_idx').on(t.gachaId, t.createdAt),
    index('managed_gacha_spins_user_day_idx').on(t.userUid, t.gachaId, t.dayKey),
  ]
);

// 71. CP Mall Private Wedding Room Bookings (3-hour server-enforced ceremony window)
export const weddingBookings = pgTable(
  'wedding_bookings',
  {
    id: text('id').primaryKey(),
    venueId: text('venue_id').notNull().default('royal-palace'),
    roomId: text('room_id').notNull().unique(),
    title: text('title').notNull(),
    partnerAUid: text('partner_a_uid').notNull(),
    partnerAPublicId: text('partner_a_public_id').notNull(),
    partnerAName: text('partner_a_name').notNull(),
    partnerAPhotoUrl: text('partner_a_photo_url'),
    partnerAFrameId: text('partner_a_frame_id'),
    partnerBUid: text('partner_b_uid').notNull(),
    partnerBPublicId: text('partner_b_public_id').notNull(),
    partnerBName: text('partner_b_name').notNull(),
    partnerBPhotoUrl: text('partner_b_photo_url'),
    partnerBFrameId: text('partner_b_frame_id'),
    ringNumber: integer('ring_number').notNull().default(1),
    ringName: text('ring_name').notNull().default('Couple Bond Ring'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('scheduled'),
    invitedGuestUids: jsonb('invited_guest_uids').$type<string[]>().notNull().default([]),
    invitedGuestsMeta: jsonb('invited_guests_meta').$type<Array<Record<string, unknown>>>().notNull().default([]),
    ringExchangeA: boolean('ring_exchange_a').notNull().default(false),
    ringExchangeB: boolean('ring_exchange_b').notNull().default(false),
    ringExchangedAt: timestamp('ring_exchanged_at', { withTimezone: true }),
    reminderSent: boolean('reminder_sent').notNull().default(false),
    giftTotalCoins: bigint('gift_total_coins', { mode: 'number' }).notNull().default(0),
    chatMessages: jsonb('chat_messages').$type<Array<Record<string, unknown>>>().notNull().default([]),
    seats: jsonb('seats').$type<Array<Record<string, unknown>>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('wedding_bookings_venue_window_idx').on(t.venueId, t.status, t.startsAt, t.endsAt),
    index('wedding_bookings_status_ends_idx').on(t.status, t.endsAt),
    index('wedding_bookings_partners_idx').on(t.partnerAUid, t.partnerBUid, t.status),
  ]
);

// 72. Persistent Room PK Battle State (survives restarts across instances)
export const roomPkStates = pgTable(
  'room_pk_states',
  {
    roomId: text('room_id').primaryKey(),
    roundId: text('round_id').notNull(),
    active: boolean('active').notNull().default(false),
    running: boolean('running').notNull().default(false),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>().notNull(),
    endsAtMs: bigint('ends_at_ms', { mode: 'number' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('room_pk_states_running_idx').on(t.running, t.endsAtMs),
  ]
);

// 73. Firebase Cloud Messaging (FCM) Device Token Registry
export const pushDeviceTokens = pgTable(
  'push_device_tokens',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    platform: text('platform').notNull().default('android'),
    deviceInfo: text('device_info'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('push_device_tokens_user_idx').on(t.userUid, t.updatedAt),
  ]
);

// 74. Voice SFU Monthly Usage Metering
export const voiceUsageMonthly = pgTable(
  'voice_usage_monthly',
  {
    monthKey: text('month_key').notNull(),
    voiceEnv: text('voice_env').notNull(),
    participantMinutes: doublePrecision('participant_minutes').notNull().default(0),
    peakConcurrentRooms: integer('peak_concurrent_rooms').notNull().default(0),
    peakConcurrentParticipants: integer('peak_concurrent_participants').notNull().default(0),
    verifiedWebhooks: integer('verified_webhooks').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.monthKey, t.voiceEnv] }),
  ]
);

// 75. VIP Profile Visitors (real backend visit records, deduplicated, respects blocks & privacy)
export const profileVisitors = pgTable(
  'profile_visitors',
  {
    id: serial('id').primaryKey(),
    targetUid: text('target_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    visitorUid: text('visitor_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    visitedAt: timestamp('visited_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('profile_visitors_target_idx').on(t.targetUid, t.visitedAt),
    index('profile_visitors_pair_idx').on(t.targetUid, t.visitorUid, t.visitedAt),
  ]
);

// 76. Group Chats
export const groupChats = pgTable(
  'group_chats',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    avatarUrl: text('avatar_url'),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('group_chats_owner_idx').on(t.ownerUid, t.updatedAt)]
);

// 77. Group Chat Members & Invitations
export const groupMembers = pgTable(
  'group_members',
  {
    id: serial('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groupChats.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'), // 'owner' | 'admin' | 'member'
    status: text('status').notNull().default('active'), // 'active' | 'invited' | 'left' | 'removed'
    muted: boolean('muted').notNull().default(false),
    invitedByUid: text('invited_by_uid'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('group_members_group_user_idx').on(t.groupId, t.userUid),
    index('group_members_user_status_idx').on(t.userUid, t.status),
  ]
);

// 78. Group Chat Messages
export const groupMessages = pgTable(
  'group_messages',
  {
    id: serial('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groupChats.id, { onDelete: 'cascade' }),
    senderUid: text('sender_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('text'), // 'text' | 'photo' | 'gift' | 'moment_share' | 'system'
    body: text('body').notNull(),
    mediaUrl: text('media_url'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('group_messages_group_idx').on(t.groupId, t.createdAt)]
);

// 79. Private Disappearing Photos (single-view timed DM photos, 5-10 seconds)
export const privatePhotos = pgTable(
  'private_photos',
  {
    id: text('id').primaryKey(),
    messageId: integer('message_id'),
    senderUid: text('sender_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    recipientUid: text('recipient_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    mediaUrl: text('media_url').notNull(),
    durationSeconds: integer('duration_seconds').notNull().default(5),
    status: text('status').notNull().default('unopened'), // 'unopened' | 'viewing' | 'expired'
    firstOpenedAt: timestamp('first_opened_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('private_photos_recipient_idx').on(t.recipientUid, t.status),
    index('private_photos_expires_idx').on(t.status, t.expiresAt),
    index('private_photos_message_idx').on(t.messageId),
  ]
);

// 80. Terms & Conditions and Game Rules Documents (Admin editable & versioned)
export const legalDocuments = pgTable(
  'legal_documents',
  {
    slug: text('slug').primaryKey(),
    category: text('category').notNull().default('policy'), // 'policy' | 'game_rule' | 'community'
    title: text('title').notNull(),
    content: text('content').notNull(),
    version: integer('version').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(10),
    requiresAcknowledgement: boolean('requires_acknowledgement').notNull().default(false),
    published: boolean('published').notNull().default(true),
    updatedByUid: text('updated_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('legal_documents_sort_idx').on(t.published, t.sortOrder)]
);

// 81. User Acknowledgements for Material Terms/Rules Changes
export const legalAcknowledgements = pgTable(
  'legal_acknowledgements',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    documentSlug: text('document_slug')
      .notNull()
      .references(() => legalDocuments.slug, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('legal_ack_user_doc_idx').on(t.userUid, t.documentSlug)]
);

// 82. Relationship Advancement Chest Progress
export const relationshipChestProgress = pgTable('relationship_chest_progress', {
  pairKey: text('pair_key').primaryKey(),
  userAUid: text('user_a_uid').notNull(),
  userBUid: text('user_b_uid').notNull(),
  tagType: text('tag_type').notNull().default('bestie'),
  cumulativeCharm: bigint('cumulative_charm', { mode: 'number' }).notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 83. Relationship Advancement Chest Claims
export const relationshipChestClaims = pgTable(
  'relationship_chest_claims',
  {
    id: serial('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    pairKey: text('pair_key').notNull(),
    tierKey: text('tier_key').notNull(),
    userUid: text('user_uid').notNull(),
    rewardsJson: jsonb('rewards_json').$type<unknown[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('rel_chest_claims_pair_tier_user_uidx').on(t.pairKey, t.tierKey, t.userUid),
    index('rel_chest_claims_pair_idx').on(t.pairKey, t.userUid),
  ]
);

// 84. Voice Room Chest User Progress
export const roomChestUserProgress = pgTable(
  'room_chest_user_progress',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid').notNull(),
    cycleKey: text('cycle_key').notNull(),
    elapsedSeconds: integer('elapsed_seconds').notNull().default(0),
    lastRoomId: text('last_room_id'),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
    claimedSlots: jsonb('claimed_slots').$type<number[]>().notNull().default([]),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('room_chest_progress_user_cycle_uidx').on(t.userUid, t.cycleKey),
    index('room_chest_progress_user_cycle_idx').on(t.userUid, t.cycleKey),
  ]
);

// 85. Voice Room Chest Claims
export const roomChestClaims = pgTable(
  'room_chest_claims',
  {
    id: serial('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    userUid: text('user_uid').notNull(),
    cycleKey: text('cycle_key').notNull(),
    slotIndex: integer('slot_index').notNull(),
    chestId: text('chest_id').notNull(),
    isVip: boolean('is_vip').notNull().default(false),
    rewardsJson: jsonb('rewards_json').$type<unknown[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('room_chest_claims_user_cycle_slot_uidx').on(t.userUid, t.cycleKey, t.slotIndex)]
);

// 86. CP Couple History Events
export const cpHistoryEvents = pgTable(
  'cp_history_events',
  {
    id: serial('id').primaryKey(),
    relationshipId: text('relationship_id'),
    actorUid: text('actor_uid').notNull(),
    partnerUid: text('partner_uid'),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull().default(''),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('cp_history_events_actor_idx').on(t.actorUid, t.createdAt),
    index('cp_history_events_partner_idx').on(t.partnerUid, t.createdAt),
    index('cp_history_events_rel_idx').on(t.relationshipId, t.createdAt),
  ]
);

// 87. CP Couple Moments (Photo & Video Memories)
export const cpMoments = pgTable(
  'cp_moments',
  {
    id: text('id').primaryKey(),
    relationshipId: text('relationship_id').notNull(),
    authorUid: text('author_uid').notNull(),
    mediaType: text('media_type').notNull(),
    mediaUrl: text('media_url').notNull(),
    caption: text('caption').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('cp_moments_rel_created_idx').on(t.relationshipId, t.createdAt)]
);

// 88. CP Couple Anniversary Claims
export const cpAnniversaryClaims = pgTable(
  'cp_anniversary_claims',
  {
    id: serial('id').primaryKey(),
    relationshipId: text('relationship_id').notNull(),
    milestoneKey: text('milestone_key').notNull(),
    claimedByUid: text('claimed_by_uid').notNull(),
    daysTogether: integer('days_together').notNull().default(0),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('cp_anniversary_claims_rel_milestone_uidx').on(t.relationshipId, t.milestoneKey),
    index('cp_anniversary_claims_rel_idx').on(t.relationshipId),
  ]
);

// 89. CP Couple Equipped Titles
export const cpEquippedTitles = pgTable(
  'cp_equipped_titles',
  {
    relationshipId: text('relationship_id').notNull(),
    userUid: text('user_uid').notNull(),
    titleKey: text('title_key').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.relationshipId, t.userUid] })]
);

// 90. Super Admin Managed Custom Titles Catalog (28 default + dynamic)
export const customTitles = pgTable(
  'custom_titles',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    imageUrl: text('image_url').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    isSystem: boolean('is_system').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('custom_titles_enabled_sort_idx').on(t.enabled, t.sortOrder),
  ]
);

// 91. Multi-Title Assignments per User (cosmetic profile-only titles with optional expiry)
export const userCustomTitles = pgTable(
  'user_custom_titles',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    titleId: text('title_id')
      .notNull()
      .references(() => customTitles.id, { onDelete: 'cascade' }),
    active: boolean('active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    assignedByUid: text('assigned_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_custom_titles_user_title_uidx').on(t.userUid, t.titleId),
    index('user_custom_titles_user_active_idx').on(t.userUid, t.active),
  ]
);

// 92. Custom Title Assignment Audit History
export const titleAssignmentHistory = pgTable(
  'title_assignment_history',
  {
    id: serial('id').primaryKey(),
    targetUid: text('target_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    titleId: text('title_id').notNull(),
    titleName: text('title_name').notNull(),
    action: text('action').notNull(), // 'assigned' | 'updated' | 'removed' | 'expired'
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    actorUid: text('actor_uid'),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('title_assign_history_target_idx').on(t.targetUid, t.createdAt),
    index('title_assign_history_created_idx').on(t.createdAt),
  ]
);

// 93. Gift Server Global Banner Notification History
export const giftServerHistory = pgTable(
  'gift_server_history',
  {
    id: serial('id').primaryKey(),
    txId: text('tx_id').notNull(),
    roomId: text('room_id'),
    roomCode: text('room_code'),
    roomTitle: text('room_title'),
    senderUid: text('sender_uid').notNull(),
    senderName: text('sender_name').notNull(),
    recipientUid: text('recipient_uid').notNull(),
    recipientName: text('recipient_name').notNull(),
    giftId: text('gift_id').notNull(),
    giftName: text('gift_name').notNull(),
    quantity: integer('quantity').notNull().default(1),
    coinsSpent: bigint('coins_spent', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('gift_server_history_created_idx').on(t.createdAt),
  ]
);

// 94. OG Packet Packages Catalog (Shop -> OG Packet)
export const ogPacketPackages = pgTable(
  'og_packet_packages',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull(),
    priceInr: integer('price_inr').notNull(),
    coverImageUrl: text('cover_image_url'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('og_packet_packages_active_sort_idx').on(t.active, t.sortOrder)]
);

// 95. User OG Packet Bag (separate from wallet coins!)
export const userOgPacketBag = pgTable(
  'user_og_packet_bag',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    packageId: text('package_id').notNull(),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull(),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_og_packet_bag_user_pkg_uidx').on(t.userUid, t.packageId),
    index('user_og_packet_bag_user_idx').on(t.userUid),
  ]
);

// 96. OG Packet Events (Voice Room, Personal Chat, Group Chat, Code Packet)
export const ogPacketEvents = pgTable(
  'og_packet_events',
  {
    id: text('id').primaryKey(),
    packetType: text('packet_type').notNull(), // 'personal_chat' | 'group_chat' | 'voice_room' | 'code'
    senderUid: text('sender_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    targetUid: text('target_uid'),
    groupId: text('group_id'),
    roomId: text('room_id'),
    roomCode: text('room_code'),
    roomTitle: text('room_title'),
    isPublicRoom: boolean('is_public_room').notNull().default(false),
    packageId: text('package_id').notNull(),
    totalCoins: bigint('total_coins', { mode: 'number' }).notNull(),
    remainingCoins: bigint('remaining_coins', { mode: 'number' }).notNull(),
    totalQty: integer('total_qty').notNull().default(1),
    claimedQty: integer('claimed_qty').notNull().default(0),
    distributionMode: text('distribution_mode').notNull().default('random'), // 'equal' | 'random'
    blessing: text('blessing').notNull().default('Time to celebrate!'),
    coverStyle: text('cover_style').notNull().default('default'),
    customCoverUrl: text('custom_cover_url'),
    customRainPacketUrl: text('custom_rain_packet_url'),
    countdownSec: integer('countdown_sec').notNull().default(10),
    rainStartsAt: timestamp('rain_starts_at', { withTimezone: true }),
    rainDurationSec: integer('rain_duration_sec').notNull().default(10),
    globalNotify: boolean('global_notify').notNull().default(false),
    redeemCode: text('redeem_code'),
    status: text('status').notNull().default('active'), // 'countdown' | 'active' | 'fully_claimed' | 'expired' | 'cancelled'
    refundedCoins: bigint('refunded_coins', { mode: 'number' }).notNull().default(0),
    top5Broadcasted: boolean('top5_broadcasted').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('og_packet_events_room_status_idx').on(t.roomId, t.status, t.createdAt),
    index('og_packet_events_sender_idx').on(t.senderUid, t.createdAt),
    index('og_packet_events_status_expires_idx').on(t.status, t.expiresAt),
    uniqueIndex('og_packet_events_code_uidx').on(t.redeemCode),
  ]
);

// 97. OG Packet Atomic Claims (1 claim per user per packet)
export const ogPacketClaims = pgTable(
  'og_packet_claims',
  {
    id: serial('id').primaryKey(),
    packetId: text('packet_id')
      .notNull()
      .references(() => ogPacketEvents.id, { onDelete: 'cascade' }),
    claimerUid: text('claimer_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    coinsClaimed: bigint('coins_claimed', { mode: 'number' }).notNull(),
    isLucky: boolean('is_lucky').notNull().default(false),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('og_packet_claims_packet_user_uidx').on(t.packetId, t.claimerUid),
    index('og_packet_claims_packet_idx').on(t.packetId, t.coinsClaimed),
    index('og_packet_claims_claimer_idx').on(t.claimerUid, t.claimedAt),
  ]
);

// 98. OG Packet Audit & Suspicious Activity Logs
export const ogPacketLogs = pgTable(
  'og_packet_logs',
  {
    id: serial('id').primaryKey(),
    eventType: text('event_type').notNull(), // 'purchased' | 'admin_granted' | 'sent' | 'claimed' | 'refunded' | 'suspicious_code_guess'
    packetId: text('packet_id'),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    packageId: text('package_id'),
    coinsAmount: bigint('coins_amount', { mode: 'number' }).notNull().default(0),
    detail: text('detail'),
    suspiciousFlag: boolean('suspicious_flag').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('og_packet_logs_user_idx').on(t.userUid, t.createdAt),
    index('og_packet_logs_type_idx').on(t.eventType, t.createdAt),
  ]
);

// 99. Super Admin Configurable Room Levels (1..30 cumulative EXP & slot thresholds)
export const roomLevelConfigs = pgTable('room_level_configs', {
  level: integer('level').primaryKey(),
  title: text('title').notNull().default(''),
  requiredExp: bigint('required_exp', { mode: 'number' }).notNull().default(0),
  seatSlots: integer('seat_slots').notNull().default(10),
  adminSlots: integer('admin_slots').notNull().default(2),
  bgUnlockCount: integer('bg_unlock_count').notNull().default(2),
  coOwnerSlots: integer('co_owner_slots').notNull().default(0),
  tier: integer('tier').notNull().default(1),
  levelUpAnimationUrl: text('level_up_animation_url'),
  unlockSummary: text('unlock_summary').notNull().default(''),
  enabled: boolean('enabled').notNull().default(true),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 100. Room Level 20+ Animated Seat Styles (Admin uploaded & assigned)
export const animatedSeatStyles = pgTable(
  'animated_seat_styles',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    animationUrl: text('animation_url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    accentColor: text('accent_color').notNull().default('#F59E0B'),
    minRoomLevel: integer('min_room_level').notNull().default(20),
    vipOnlyLevel: integer('vip_only_level').notNull().default(0),
    published: boolean('published').notNull().default(true),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('animated_seat_styles_sort_idx').on(t.active, t.published, t.sortOrder)]
);

// 101. Deduplicated Server-Wide VIP Level-Up Broadcasts (VIP 7-18 default)
export const vipUpgradeBroadcasts = pgTable(
  'vip_upgrade_broadcasts',
  {
    id: serial('id').primaryKey(),
    eventKey: text('event_key').notNull().unique(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    fromLevel: integer('from_level').notNull(),
    toLevel: integer('to_level').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('vip_upgrade_broadcasts_user_idx').on(t.userUid, t.createdAt)]
);

// 102. OG Packet Rain Participant Sessions (single active session per user per packet)
export const ogPacketRainSessions = pgTable(
  'og_packet_rain_sessions',
  {
    id: serial('id').primaryKey(),
    packetId: text('packet_id')
      .notNull()
      .references(() => ogPacketEvents.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    packetsGrabbed: integer('packets_grabbed').notNull().default(0),
    totalCoinsEarned: bigint('total_coins_earned', { mode: 'number' }).notNull().default(0),
    finalized: boolean('finalized').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    lastGrabAt: timestamp('last_grab_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('og_packet_rain_sessions_pkt_user_uidx').on(t.packetId, t.userUid),
    index('og_packet_rain_sessions_pkt_idx').on(t.packetId, t.totalCoinsEarned),
  ]
);

// 103. OG Packet Rain Individual Grab Ledger (atomic pool-capped, early-disconnect safe)
export const ogPacketRainGrabs = pgTable(
  'og_packet_rain_grabs',
  {
    id: serial('id').primaryKey(),
    packetId: text('packet_id')
      .notNull()
      .references(() => ogPacketEvents.id, { onDelete: 'cascade' }),
    sessionId: integer('session_id').notNull(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    coinsAwarded: bigint('coins_awarded', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('og_packet_rain_grabs_pkt_idx').on(t.packetId, t.createdAt),
    index('og_packet_rain_grabs_user_idx').on(t.userUid, t.packetId),
  ]
);

// 104. CP Soul-Realm Reward Unlocks & Claims (Idempotent per relationship + reward key)
export const cpSoulRealmClaims = pgTable(
  'cp_soul_realm_claims',
  {
    id: serial('id').primaryKey(),
    relationshipId: text('relationship_id')
      .notNull()
      .references(() => cpRelationships.id, { onDelete: 'cascade' }),
    rewardKey: text('reward_key').notNull(),
    levelRequired: integer('level_required').notNull().default(1),
    claimedByUid: text('claimed_by_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    rewardPayload: jsonb('reward_payload').$type<Record<string, unknown>>().notNull().default({}),
    idempotencyKey: text('idempotency_key').notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('cp_soul_realm_claims_rel_reward_uidx').on(t.relationshipId, t.rewardKey, t.claimedByUid),
    uniqueIndex('cp_soul_realm_claims_idem_uidx').on(t.idempotencyKey),
    index('cp_soul_realm_claims_rel_idx').on(t.relationshipId),
  ]
);

// 105. CP Soul-Realm Shared EXP Ledger (Server-authoritative duplicate prevention)
export const cpSoulRealmExpLedger = pgTable(
  'cp_soul_realm_exp_ledger',
  {
    id: serial('id').primaryKey(),
    relationshipId: text('relationship_id')
      .notNull()
      .references(() => cpRelationships.id, { onDelete: 'cascade' }),
    actorUid: text('actor_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    delta: bigint('delta', { mode: 'number' }).notNull(),
    expAfter: bigint('exp_after', { mode: 'number' }).notNull(),
    levelAfter: integer('level_after').notNull().default(1),
    source: text('source').notNull(), // 'daily_checkin' | 'cp_gift' | 'cp_moment' | 'anniversary' | 'water_tree' | 'feed_pet' | 'play_together' | 'admin_adjust'
    referenceId: text('reference_id'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('cp_soul_realm_exp_ledger_idem_uidx').on(t.idempotencyKey),
    index('cp_soul_realm_exp_ledger_rel_idx').on(t.relationshipId, t.createdAt),
  ]
);

// 106. CP Soul-Realm Interactive Couple Activities (Water Tree, Feed Pet, Play Together)
export const cpSoulRealmActivities = pgTable(
  'cp_soul_realm_activities',
  {
    id: serial('id').primaryKey(),
    relationshipId: text('relationship_id')
      .notNull()
      .references(() => cpRelationships.id, { onDelete: 'cascade' }),
    actorUid: text('actor_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    activityType: text('activity_type').notNull(), // 'water_tree' | 'feed_pet' | 'play_together' | 'daily_checkin'
    activityKey: text('activity_key').notNull(),
    expAwarded: integer('exp_awarded').notNull().default(0),
    coinCost: integer('coin_cost').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('cp_soul_realm_activities_idem_uidx').on(t.idempotencyKey),
    index('cp_soul_realm_activities_rel_idx').on(t.relationshipId, t.createdAt),
  ]
);








