import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@firebase/firestore';
import {
  appletAuth,
  db,
  handleFirestoreError,
  isFirestoreActiveForAuth,
  OperationType,
} from '../firebase';

const lastPublicProfileSigByUid = new Map<string, string>();
const lastPresenceSigByUid = new Map<string, string>();
const lastPrivateProfileSigByUid = new Map<string, string>();
const lastOfficialFrameSigByUid = new Map<string, string>();

export function resetFirestoreSyncCaches(): void {
  lastPublicProfileSigByUid.clear();
  lastPresenceSigByUid.clear();
  lastPrivateProfileSigByUid.clear();
  lastOfficialFrameSigByUid.clear();
}

export async function syncOwnFirestorePresenceAndProfile(params: {
  publicId: string;
  name: string;
  handle: string;
  photoUrl?: string | null;
  equippedFrameId?: string | null;
  isOfficialAdmin?: boolean;
  gender?: 'Male' | 'Female' | 'Other';
  age?: number;
  profileCompleted?: boolean;
  vipLevel?: number;
  charmLevel?: number;
  online: boolean;
  email?: string | null;
  provider?: 'google' | 'facebook';
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const uid = fbUser.uid;
  const safePublicId =
    String(params.publicId || uid)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'user';
  const rawPhoto = params.photoUrl ? String(params.photoUrl).trim() : '';
  const safeFirestorePhotoUrl =
    rawPhoto && !(rawPhoto.startsWith('data:') && rawPhoto.length > 1024)
      ? rawPhoto.slice(0, 1024)
      : null;
  const safeGender: 'Male' | 'Female' | 'Other' | undefined =
    params.gender === 'Male' || params.gender === 'Female' || params.gender === 'Other'
      ? params.gender
      : undefined;
  const safeAge: number | undefined =
    typeof params.age === 'number' && Number.isFinite(params.age) && params.age >= 13 && params.age <= 120
      ? Math.floor(params.age)
      : undefined;
  const rawFrameId = params.equippedFrameId ? String(params.equippedFrameId).slice(0, 64) : null;
  const safeFrameId =
    rawFrameId === 'frame-official-admin' && !params.isOfficialAdmin ? null : rawFrameId;
  const safeName = String(params.name || 'OG Player').trim().slice(0, 64) || 'OG Player';
  const safeHandle = String(params.handle || `@${safePublicId}`).trim().slice(0, 48) || `@${safePublicId}`;
  const isOnline = Boolean(params.online);
  const forceFlush = !isOnline;

  const publicSig = JSON.stringify([
    safePublicId,
    safeName,
    safeHandle,
    safeFirestorePhotoUrl,
    safeFrameId,
    safeGender ?? null,
    safeAge ?? null,
    typeof params.profileCompleted === 'boolean' ? params.profileCompleted : null,
    isOnline,
  ]);
  const publicPath = `userPublicProfiles/${uid}`;
  if (forceFlush || lastPublicProfileSigByUid.get(uid) !== publicSig) {
    try {
      const publicRef = doc(db, 'userPublicProfiles', uid);
      const snap = await getDoc(publicRef);
      const payloadBase: Record<string, unknown> = {
        uid,
        publicId: safePublicId,
        name: safeName,
        handle: safeHandle,
        photoUrl: safeFirestorePhotoUrl,
        equippedFrameId: safeFrameId,
        online: isOnline,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeGender !== undefined) payloadBase.gender = safeGender;
      if (safeAge !== undefined) payloadBase.age = safeAge;
      if (typeof params.profileCompleted === 'boolean') {
        payloadBase.profileCompleted = params.profileCompleted;
      }
      if (!snap.exists()) {
        await setDoc(publicRef, {
          ...payloadBase,
          vipLevel: 0,
          charmLevel: 0,
          createdAt: serverTimestamp(),
        });
      } else {
        const updatePatch: Record<string, unknown> = {
          name: payloadBase.name,
          handle: payloadBase.handle,
          photoUrl: payloadBase.photoUrl,
          equippedFrameId: payloadBase.equippedFrameId,
          online: payloadBase.online,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (safeGender !== undefined) updatePatch.gender = safeGender;
        if (safeAge !== undefined) updatePatch.age = safeAge;
        if (typeof params.profileCompleted === 'boolean') {
          updatePatch.profileCompleted = params.profileCompleted;
        }
        await updateDoc(publicRef, updatePatch);
      }
      lastPublicProfileSigByUid.set(uid, publicSig);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, publicPath);
      } catch {
        // Logged cleanly by handleFirestoreError without disrupting session
      }
    }
  }

  const presenceSig = JSON.stringify([safePublicId, isOnline]);
  const presencePath = `presence/${uid}`;
  if (forceFlush || lastPresenceSigByUid.get(uid) !== presenceSig) {
    try {
      const presenceRef = doc(db, 'presence', uid);
      const presenceSnap = await getDoc(presenceRef);
      if (!presenceSnap.exists()) {
        await setDoc(presenceRef, {
          uid,
          publicId: safePublicId,
          online: isOnline,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(presenceRef, {
          online: isOnline,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      lastPresenceSigByUid.set(uid, presenceSig);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, presencePath);
      } catch {
        // Logged cleanly by handleFirestoreError without disrupting session
      }
    }
  }

  const safeEmail = params.email ? String(params.email).slice(0, 254) : null;
  const safeProvider = params.provider === 'facebook' ? 'facebook' : 'google';
  const privateSig = JSON.stringify([safePublicId, safeEmail, safeProvider]);
  const privatePath = `userPrivate/${uid}`;
  if (lastPrivateProfileSigByUid.get(uid) !== privateSig) {
    try {
      const privRef = doc(db, 'userPrivate', uid);
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          uid,
          publicId: safePublicId,
          email: safeEmail,
          provider: safeProvider,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(privRef, {
          email: safeEmail,
          provider: safeProvider,
          updatedAt: serverTimestamp(),
        });
      }
      lastPrivateProfileSigByUid.set(uid, privateSig);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, privatePath);
      } catch {
        // Logged cleanly by handleFirestoreError
      }
    }
  }
}

export async function syncVoiceRoomStateToFirestore(params: {
  roomId: string;
  roomCode?: string;
  title?: string;
  ownerUid?: string;
  ownerPublicId?: string;
  roomMode?: string;
  roomLevel?: number;
  roomXp?: number;
  bgThemeId?: string;
  topMiddleSeat?: {
    userUid?: string;
    publicId?: string;
    name?: string;
    photoUrl?: string | null;
    vipLevel?: number;
  } | null;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanRoomId = String(params.roomId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!cleanRoomId) return;
  const path = `voiceRooms/${cleanRoomId}`;
  try {
    const firestoreDb = db;
    const ref = doc(firestoreDb, 'voiceRooms', cleanRoomId);
    const topSeat = params.topMiddleSeat;
    const baseData = {
      roomId: cleanRoomId,
      roomCode: String(params.roomCode || cleanRoomId).slice(0, 32),
      title: String(params.title || 'Voice Room').slice(0, 80),
      ownerUid: fbUser.uid,
      ownerPublicId: String(params.ownerPublicId || fbUser.uid).slice(0, 24),
      roomMode: String(params.roomMode || 'Normal').slice(0, 32),
      roomLevel: Math.max(1, Math.min(30, Math.floor(Number(params.roomLevel || 1)))),
      roomXp: Math.max(0, Math.floor(Number(params.roomXp || 0))),
      topMiddleSeatUid: topSeat ? fbUser.uid : null,
      topMiddleSeatPublicId: topSeat?.publicId ? String(topSeat.publicId).slice(0, 24) : null,
      topMiddleSeatName: topSeat?.name ? String(topSeat.name).slice(0, 64) : null,
      topMiddleSeatPhotoUrl:
        topSeat?.photoUrl && !(topSeat.photoUrl.startsWith('data:') && topSeat.photoUrl.length > 1024)
          ? topSeat.photoUrl.slice(0, 1024)
          : null,
      topMiddleSeatVip: topSeat ? Math.max(0, Math.min(20, Math.floor(Number(topSeat.vipLevel || 0)))) : null,
      updatedAt: serverTimestamp(),
    };
    await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, baseData);
        return;
      }
      const existing = snap.data();
      if (existing?.ownerUid === fbUser.uid) {
        const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (params.title) patch.title = baseData.title;
        if (params.roomMode) patch.roomMode = baseData.roomMode;
        if (params.roomLevel !== undefined) patch.roomLevel = baseData.roomLevel;
        if (params.roomXp !== undefined) patch.roomXp = baseData.roomXp;
        if (topSeat !== undefined) {
          patch.topMiddleSeatUid = baseData.topMiddleSeatUid;
          patch.topMiddleSeatPublicId = baseData.topMiddleSeatPublicId;
          patch.topMiddleSeatName = baseData.topMiddleSeatName;
          patch.topMiddleSeatPhotoUrl = baseData.topMiddleSeatPhotoUrl;
          patch.topMiddleSeatVip = baseData.topMiddleSeatVip;
        }
        tx.update(ref, patch);
      } else if (
        topSeat !== undefined &&
        ((!existing?.topMiddleSeatUid && baseData.topMiddleSeatUid === fbUser.uid) ||
          (existing?.topMiddleSeatUid === fbUser.uid && !baseData.topMiddleSeatUid))
      ) {
        tx.update(ref, {
          topMiddleSeatUid: baseData.topMiddleSeatUid,
          topMiddleSeatPublicId: baseData.topMiddleSeatPublicId,
          topMiddleSeatName: baseData.topMiddleSeatName,
          topMiddleSeatPhotoUrl: baseData.topMiddleSeatPhotoUrl,
          topMiddleSeatVip: baseData.topMiddleSeatVip,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncVoiceRoomSeatToFirestore(params: {
  roomId: string;
  seatIndex: number;
  occupant: {
    publicId?: string;
    name?: string;
    photoUrl?: string | null;
    vipLevel?: number;
    isMuted?: boolean;
  } | null;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanRoomId = String(params.roomId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const seatIdx = Math.floor(Number(params.seatIndex));
  if (!cleanRoomId || !Number.isInteger(seatIdx) || seatIdx < 0 || seatIdx > 24) return;
  const seatId = `seat_${seatIdx}`;
  const path = `voiceRooms/${cleanRoomId}/seats/${seatId}`;

  try {
    const firestoreDb = db;
    const roomRef = doc(firestoreDb, 'voiceRooms', cleanRoomId);
    const seatRef = doc(firestoreDb, 'voiceRooms', cleanRoomId, 'seats', seatId);

    const safePhoto =
      params.occupant?.photoUrl &&
      !(params.occupant.photoUrl.startsWith('data:') && params.occupant.photoUrl.length > 1024)
        ? params.occupant.photoUrl.slice(0, 1024)
        : null;

    await runTransaction(firestoreDb, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const roomData = roomSnap.data();
      const seatSnap = await tx.get(seatRef);

      if (!seatSnap.exists()) {
        if (!params.occupant) return;
        tx.set(seatRef, {
          roomId: cleanRoomId,
          seatId,
          seatIndex: seatIdx,
          occupantUid: fbUser.uid,
          occupantPublicId: String(params.occupant.publicId || fbUser.uid).slice(0, 24),
          occupantName: String(params.occupant.name || 'OG Player').slice(0, 64),
          occupantPhotoUrl: safePhoto,
          vipLevel: Math.max(0, Math.min(20, Math.floor(Number(params.occupant.vipLevel || 0)))),
          ...(typeof params.occupant.isMuted === 'boolean' ? { isMuted: params.occupant.isMuted } : {}),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const existingSeat = seatSnap.data();
      const currentOccupant = existingSeat?.occupantUid ?? null;
      const isController =
        roomData?.ownerUid === fbUser.uid ||
        (Array.isArray(roomData?.adminUids) && roomData.adminUids.includes(fbUser.uid));

      if (params.occupant) {
        // Atomic seat check: do not overwrite another seated user unless room controller
        if (currentOccupant && currentOccupant !== fbUser.uid && !isController) {
          return;
        }
        tx.update(seatRef, {
          occupantUid: fbUser.uid,
          occupantPublicId: String(params.occupant.publicId || fbUser.uid).slice(0, 24),
          occupantName: String(params.occupant.name || 'OG Player').slice(0, 64),
          occupantPhotoUrl: safePhoto,
          vipLevel: Math.max(0, Math.min(20, Math.floor(Number(params.occupant.vipLevel || 0)))),
          ...(typeof params.occupant.isMuted === 'boolean' ? { isMuted: params.occupant.isMuted } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        if (currentOccupant !== fbUser.uid && !isController) {
          return;
        }
        tx.update(seatRef, {
          occupantUid: null,
          occupantPublicId: null,
          occupantName: null,
          occupantPhotoUrl: null,
          vipLevel: null,
          isMuted: null,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncVoiceRoomPointsToFirestore(params: {
  roomId: string;
  publicId?: string;
  userUid?: string;
  userName?: string;
  pts?: number;
  points?: number;
  totalRoomPts?: number;
  roomTotalPts?: number;
  lastReason?: string;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanRoomId = String(params.roomId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!cleanRoomId) return;
  const path = `voiceRooms/${cleanRoomId}/points/${fbUser.uid}`;
  try {
    const roomSnap = await getDoc(doc(db, 'voiceRooms', cleanRoomId));
    if (!roomSnap.exists()) return;
    await setDoc(
      doc(db, 'voiceRooms', cleanRoomId, 'points', fbUser.uid),
      {
        roomId: cleanRoomId,
        uid: fbUser.uid,
        publicId: String(params.publicId || params.userUid || fbUser.uid).slice(0, 24),
        userName: String(params.userName || 'OG Player').slice(0, 64),
        pts: Math.max(0, Math.floor(Number(params.pts ?? params.points ?? 0))),
        totalRoomPts: Math.max(0, Math.floor(Number(params.totalRoomPts ?? params.roomTotalPts ?? 0))),
        lastReason: String(params.lastReason || 'activity').slice(0, 160),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncGiftTransactionToFirestore(params: {
  id?: string;
  txId?: string;
  idempotencyKey?: string;
  senderUid?: string;
  senderPublicId?: string;
  senderName: string;
  recipientUid?: string;
  recipientUidOrId?: string;
  recipientPublicId?: string;
  recipientName?: string;
  giftId: string;
  giftName: string;
  quantity: number;
  coinsSpent: number;
  charmAwarded?: number;
  charmEarned?: number;
  roomId?: string | null;
  customMessage?: string | null;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanTxId = String(params.txId || params.id || params.idempotencyKey || `tx_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  const cleanRecipient = String(
    params.recipientUidOrId || params.recipientUid || params.recipientPublicId || 'user'
  )
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  const path = `giftTransactions/${cleanTxId}`;
  try {
    await setDoc(doc(db, 'giftTransactions', cleanTxId), {
      txId: cleanTxId,
      senderUid: fbUser.uid,
      senderPublicId: String(params.senderPublicId || params.senderUid || fbUser.uid).slice(0, 24),
      senderName: String(params.senderName || 'OG Player').slice(0, 64),
      recipientUid: cleanRecipient,
      recipientPublicId: String(params.recipientPublicId || params.recipientUid || cleanRecipient).slice(0, 24),
      recipientName: String(params.recipientName || 'Friend').slice(0, 64),
      giftId: String(params.giftId || 'gift').slice(0, 64),
      giftName: String(params.giftName || 'Gift').slice(0, 80),
      quantity: Math.max(1, Math.min(999, Math.floor(Number(params.quantity || 1)))),
      coinsSpent: Math.max(0, Math.floor(Number(params.coinsSpent || 0))),
      charmAwarded: Math.max(0, Math.floor(Number(params.charmAwarded ?? params.charmEarned ?? 0))),
      roomId: params.roomId ? String(params.roomId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) : null,
      customMessage: params.customMessage ? String(params.customMessage).slice(0, 80) : null,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

/**
 * Legacy one-time charm reset helper intentionally disabled to prevent accidental
 * global charm wipes or unbounded Firestore collection scans on admin login.
 * Charm resets are exclusively triggered via the explicit Super Admin API action.
 */
export async function resetAllFirestoreCharmOnceIfAdmin(_email?: string | null): Promise<void> {
  return;
}

export async function syncManagedChestToFirestore(chest: {
  id: string;
  name: string;
  description?: string;
  category?: string;
  coverImageUrl?: string | null;
  closedImageUrl?: string | null;
  openedImageUrl?: string | null;
  openingAnimationStyle?: string;
  enabled: boolean;
  rewardCount?: number;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanId = String(chest.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!cleanId) return;
  const path = `managedChests/${cleanId}`;
  try {
    await setDoc(
      doc(db, 'managedChests', cleanId),
      {
        chestId: cleanId,
        name: String(chest.name || 'Treasure Chest').slice(0, 96),
        description: String(chest.description || '').slice(0, 400),
        category: ['global', 'event', 'vip'].includes(String(chest.category))
          ? chest.category
          : 'global',
        coverImageUrl: chest.coverImageUrl ? String(chest.coverImageUrl).slice(0, 2048) : null,
        closedImageUrl: chest.closedImageUrl ? String(chest.closedImageUrl).slice(0, 2048) : null,
        openedImageUrl: chest.openedImageUrl ? String(chest.openedImageUrl).slice(0, 2048) : null,
        openingAnimationStyle: String(chest.openingAnimationStyle || 'gold_burst').slice(0, 48),
        enabled: Boolean(chest.enabled),
        rewardCount: Math.max(0, Math.min(100, Math.floor(Number(chest.rewardCount || 0)))),
        updatedByUid: fbUser.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncManagedGachaToFirestore(gacha: {
  id: string;
  name: string;
  description?: string;
  coverImageUrl?: string | null;
  openingAnimationStyle?: string;
  costCurrency?: string;
  costPerSpin?: number;
  freeDailyAttempts?: number;
  dailySpinLimit?: number;
  enabled: boolean;
  rewardCount?: number;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanId = String(gacha.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!cleanId) return;
  const path = `managedGachas/${cleanId}`;
  try {
    await setDoc(
      doc(db, 'managedGachas', cleanId),
      {
        gachaId: cleanId,
        name: String(gacha.name || 'Velocity Gacha').slice(0, 96),
        description: String(gacha.description || '').slice(0, 400),
        coverImageUrl: gacha.coverImageUrl ? String(gacha.coverImageUrl).slice(0, 2048) : null,
        openingAnimationStyle: String(gacha.openingAnimationStyle || 'crystal_orb').slice(0, 48),
        costCurrency: 'coins',
        costPerSpin: Math.max(0, Math.floor(Number(gacha.costPerSpin || 0))),
        freeDailyAttempts: Math.max(0, Math.min(100, Math.floor(Number(gacha.freeDailyAttempts || 0)))),
        dailySpinLimit: Math.max(0, Math.min(10000, Math.floor(Number(gacha.dailySpinLimit || 50)))),
        enabled: Boolean(gacha.enabled),
        rewardCount: Math.max(0, Math.min(100, Math.floor(Number(gacha.rewardCount || 0)))),
        updatedByUid: fbUser.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncOfficialAdminFrameInFirestore(params: {
  uid: string;
  publicId: string;
  role: string;
  active: boolean;
  assignedByUid?: string | null;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanUid = String(params.uid || '').trim().slice(0, 128);
  if (!cleanUid || !/^[a-zA-Z0-9_-]+$/.test(cleanUid)) return;
  const path = `adminExclusiveFrames/${cleanUid}`;
  const isOfficial = params.role === 'admin' || params.role === 'super_admin';
  const frameSig = JSON.stringify([params.publicId || cleanUid, params.role, Boolean(params.active && isOfficial)]);
  if (lastOfficialFrameSigByUid.get(cleanUid) === frameSig) return;

  try {
    const ref = doc(db, 'adminExclusiveFrames', cleanUid);
    if (!params.active || !isOfficial) {
      const existing = await getDoc(ref).catch(() => null);
      if (existing?.exists()) {
        await deleteDoc(ref);
      }
      lastOfficialFrameSigByUid.set(cleanUid, frameSig);
      return;
    }

    const snap = await getDoc(ref).catch(() => null);
    if (snap?.exists()) {
      await updateDoc(ref, {
        publicId: String(params.publicId || cleanUid).slice(0, 24),
        role: params.role,
        permanent: true,
        active: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: cleanUid,
        publicId: String(params.publicId || cleanUid).slice(0, 24),
        frameId: 'frame-official-admin',
        role: params.role,
        permanent: true,
        active: true,
        assignedByUid: params.assignedByUid ? String(params.assignedByUid).slice(0, 128) : fbUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    lastOfficialFrameSigByUid.set(cleanUid, frameSig);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully
    }
  }
}

export async function syncOwnOfficialAdminFrameInFirestore(params: {
  publicId: string;
  role: string;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  if (params.role !== 'admin' && params.role !== 'super_admin') return;
  await syncOfficialAdminFrameInFirestore({
    uid: fbUser.uid,
    publicId: params.publicId || fbUser.uid,
    role: params.role,
    active: true,
    assignedByUid: fbUser.uid,
  });
}

export async function syncAdminRoleAndFrameInFirestore(params: {
  targetUid: string;
  targetPublicId: string;
  role: string;
}): Promise<void> {
  if (!db || !isFirestoreActiveForAuth()) return;
  const fbUser = appletAuth?.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanUid = String(params.targetUid || '').trim().slice(0, 128);
  if (!cleanUid || !/^[a-zA-Z0-9_-]+$/.test(cleanUid)) return;

  const adminPanelRoles = new Set(['super_admin', 'admin', 'game_admin', 'moderator', 'support_staff']);
  const adminRef = doc(db, 'admins', cleanUid);
  const framePath = `adminExclusiveFrames/${cleanUid}`;

  try {
    if (adminPanelRoles.has(params.role)) {
      const snap = await getDoc(adminRef).catch(() => null);
      await setDoc(
        adminRef,
        {
          uid: cleanUid,
          role: params.role,
          active: true,
          createdAt: snap?.exists() ? snap.data()?.createdAt || serverTimestamp() : serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      const snap = await getDoc(adminRef).catch(() => null);
      if (snap?.exists()) {
        await deleteDoc(adminRef);
      }
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, `admins/${cleanUid}`);
    } catch {
      // Handled gracefully
    }
  }

  const isOfficial = params.role === 'admin' || params.role === 'super_admin';
  try {
    await syncOfficialAdminFrameInFirestore({
      uid: cleanUid,
      publicId: params.targetPublicId || cleanUid,
      role: params.role,
      active: isOfficial,
      assignedByUid: fbUser.uid,
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, framePath);
    } catch {
      // Handled gracefully
    }
  }

  if (!isOfficial) {
    try {
      const profRef = doc(db, 'userPublicProfiles', cleanUid);
      const profSnap = await getDoc(profRef).catch(() => null);
      if (profSnap?.exists() && profSnap.data()?.equippedFrameId === 'frame-official-admin') {
        await updateDoc(profRef, {
          equippedFrameId: null,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal mirror cleanup
    }
  }
}

const VALID_REL_TIERS = new Set(['normal', 'advance', 'rare', 'epic', 'legendary']);

function buildDeterministicRelPairKey(uidA: string, uidB: string): string {
  const cleanA = String(uidA || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const cleanB = String(uidB || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (!cleanA || !cleanB || cleanA === cleanB) return '';
  return [cleanA, cleanB].sort().join('__');
}

/**
 * Permanently persists Relationship Chest charm progress for an active relationship pair
 * into Firestore (`relationshipChestProgress/{pairKey}`).
 * Only executes when the signed-in Firebase user is one of the two partners.
 */
export async function syncRelationshipChestProgressToFirestore(params: {
  userAUid: string;
  userBUid: string;
  cumulativeCharm: number;
  activeTagLabel?: string | null;
  unlockedTiers: string[];
  roomId?: string | null;
}): Promise<void> {
  if (!isFirestoreActiveForAuth() || !db || !appletAuth) return;
  const fbUser = appletAuth.currentUser;
  if (!fbUser?.uid) return;

  const sorted = [
    String(params.userAUid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120),
    String(params.userBUid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120),
  ].sort();
  const [userAUid, userBUid] = sorted;
  if (!userAUid || !userBUid || userAUid === userBUid) return;
  if (fbUser.uid !== userAUid && fbUser.uid !== userBUid) return;

  const pairKey = buildDeterministicRelPairKey(userAUid, userBUid);
  if (!pairKey) return;

  const safeCharm = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(params.cumulativeCharm || 0))));
  const safeUnlocked = Array.from(
    new Set((params.unlockedTiers || []).filter((t) => VALID_REL_TIERS.has(String(t))))
  ).slice(0, 5);
  const safeTag = params.activeTagLabel ? String(params.activeTagLabel).trim().slice(0, 48) : 'BOND';
  const safeRoomId = params.roomId ? String(params.roomId).trim().slice(0, 96) : '';
  const path = `relationshipChestProgress/${pairKey}`;

  try {
    const ref = doc(db, 'relationshipChestProgress', pairKey);
    const existing = await getDoc(ref).catch(() => null);
    const prevCharm = existing?.exists() ? Number(existing.data()?.cumulativeCharm || 0) : 0;
    const monotonicCharm = Math.max(prevCharm, safeCharm);

    await setDoc(
      ref,
      {
        pairKey,
        userAUid,
        userBUid,
        cumulativeCharm: monotonicCharm,
        activeTagLabel: safeTag,
        unlockedTiers: safeUnlocked,
        roomId: safeRoomId,
        createdAt: existing?.exists() ? existing.data()?.createdAt || serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Handled gracefully without breaking room flow
    }
  }
}

/**
 * Permanently persists an immutable Relationship Chest claim record into Firestore
 * (`relationshipChestClaims/{pairKey}_{tierKey}_{claimerUid}`) to prevent duplicates
 * and maintain full cross-device claim history.
 */
export async function syncRelationshipChestClaimToFirestore(params: {
  userAUid: string;
  userBUid: string;
  tierKey: string;
  tierName: string;
  requiredCharm: number;
  cumulativeCharmAtClaim: number;
  rewardsSummary: string;
  roomId?: string | null;
}): Promise<void> {
  if (!isFirestoreActiveForAuth() || !db || !appletAuth) return;
  const fbUser = appletAuth.currentUser;
  if (!fbUser?.uid) return;

  const tierKey = String(params.tierKey || '').trim().toLowerCase();
  if (!VALID_REL_TIERS.has(tierKey)) return;

  const cleanA = String(params.userAUid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const cleanB = String(params.userBUid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (!cleanA || !cleanB || cleanA === cleanB) return;
  if (fbUser.uid !== cleanA && fbUser.uid !== cleanB) return;

  const partnerUid = fbUser.uid === cleanA ? cleanB : cleanA;
  const pairKey = buildDeterministicRelPairKey(cleanA, cleanB);
  if (!pairKey) return;

  const claimId = `${pairKey}_${tierKey}_${fbUser.uid}`.slice(0, 256);
  const path = `relationshipChestClaims/${claimId}`;

  try {
    const ref = doc(db, 'relationshipChestClaims', claimId);
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) return; // Already permanently recorded

    await setDoc(ref, {
      claimId,
      pairKey,
      claimerUid: fbUser.uid,
      partnerUid,
      tierKey,
      tierName: String(params.tierName || tierKey).trim().slice(0, 64),
      requiredCharm: Math.max(0, Math.min(1_000_000_000, Math.floor(Number(params.requiredCharm || 0)))),
      cumulativeCharmAtClaim: Math.max(
        0,
        Math.min(1_000_000_000, Math.floor(Number(params.cumulativeCharmAtClaim || 0)))
      ),
      rewardsSummary: String(params.rewardsSummary || '').trim().slice(0, 320),
      roomId: params.roomId ? String(params.roomId).trim().slice(0, 96) : '',
      claimedAt: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // Handled gracefully
    }
  }
}

/**
 * Permanently persists a Room Chest claim record into Firestore
 * (`roomChestClaims/{claimerUid}_{slotIndex}_{cycleKey}`) scoped strictly
 * to the authenticated Firebase user.
 */
export async function syncRoomChestClaimToFirestore(params: {
  slotIndex: number;
  slotName: string;
  cycleKey: string;
  rewardsSummary: string;
  roomId?: string | null;
}): Promise<void> {
  if (!isFirestoreActiveForAuth() || !db || !appletAuth) return;
  const fbUser = appletAuth.currentUser;
  if (!fbUser?.uid) return;

  const slotIndex = Math.floor(Number(params.slotIndex || 0));
  if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 8) return;

  const cleanCycleKey = String(params.cycleKey || 'never')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  if (!cleanCycleKey) return;

  const claimId = `${fbUser.uid}_slot${slotIndex}_${cleanCycleKey}`.slice(0, 220);
  const path = `roomChestClaims/${claimId}`;

  try {
    const ref = doc(db, 'roomChestClaims', claimId);
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) return;

    await setDoc(ref, {
      claimId,
      claimerUid: fbUser.uid,
      slotIndex,
      slotName: String(params.slotName || `Room Chest ${slotIndex}`).trim().slice(0, 80),
      cycleKey: cleanCycleKey,
      rewardsSummary: String(params.rewardsSummary || '').trim().slice(0, 320),
      roomId: params.roomId ? String(params.roomId).trim().slice(0, 96) : '',
      claimedAt: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // Handled gracefully
    }
  }
}


