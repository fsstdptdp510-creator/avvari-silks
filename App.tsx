import React, { useState, useEffect, useMemo } from 'react';
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  StyleSheet,
  StatusBar,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const COLORS = {
  bg: '#FAF8F5',
  card: '#FFFFFF',
  maroon: '#6D1D33',
  maroonLight: '#F9EEF1',
  gold: '#B6892B',
  green: '#0E8A4B',
  text: '#1C1B1A',
  muted: '#6E6A66',
  border: '#E8E3DC',
};

interface Weaver {
  id: string;
  name: string;
  looms: number;
  ratePerSaree: number;
}

interface Warp {
  id: string;
  weaverId: string;
  warpNumber: number;
  totalSarees: number;
  lotName: string;
}

interface Handover {
  id: string;
  weaverId: string;
  warpId: string;
  sareesCount: number;
  date: string;
  status: 'pending' | 'confirmed';
}

interface MaterialEntry {
  id: string;
  weaverId: string;
  itemName: string;
  weightKg: number;
  date: string;
}

interface PaymentEntry {
  id: string;
  weaverId: string;
  amount: number;
  note: string;
  date: string;
}

interface AppData {
  shopName: string;
  shopPin: string;
  weavers: Weaver[];
  warps: Warp[];
  handovers: Handover[];
  materials: MaterialEntry[];
  payments: PaymentEntry[];
}

const STORAGE_KEY = '@avvari_silks_ledger_v1';

const INITIAL_DATA: AppData = {
  shopName: 'Avvari Silks',
  shopPin: '1234',
  weavers: [{ id: 'w1', name: 'Chiru', looms: 1, ratePerSaree: 1400 }],
  warps: [{ id: 'wp1', weaverId: 'w1', warpNumber: 1, totalSarees: 40, lotName: 'Lot #1' }],
  handovers: [],
  materials: [],
  payments: [],
};

// Error boundary so any JS error shows on screen instead of closing
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#FFF' }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: COLORS.maroon, marginBottom: 8 }}>
            Something went wrong
          </Text>
          <Text style={{ color: COLORS.text }}>{this.state.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function AvvariSilksApp() {
  const [data, setData] = useState<AppData>(INITIAL_DATA);
  const [loaded, setLoaded] = useState(false);

  const [mode, setMode] = useState<'shop' | 'weaver'>('shop');
  const [selectedWeaverId, setSelectedWeaverId] = useState<string>('w1');
  const [weaverScreen, setWeaverScreen] = useState<'home' | 'payments'>('home');
  const [shopTab, setShopTab] = useState<'weavers' | 'handovers' | 'materials'>('weavers');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalType, setModalType] = useState<
    | null
    | 'addWeaver'
    | 'assignWarp'
    | 'issueMaterial'
    | 'recordPayment'
    | 'handoverEntry'
    | 'pinPrompt'
    | 'settings'
    | 'switchWeaver'
  >(null);

  const [wName, setWName] = useState('');
  const [wLooms, setWLooms] = useState('1');
  const [wRate, setWRate] = useState('1400');

  const [formWeaverId, setFormWeaverId] = useState('w1');
  const [warpSarees, setWarpSarees] = useState('40');
  const [warpLot, setWarpLot] = useState('');

  const [matItem, setMatItem] = useState('Mulberry Silk Yarn');
  const [matKg, setMatKg] = useState('');

  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('Cash / UPI');

  const [handoverCount, setHandoverCount] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && mounted) {
          const parsed: AppData = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.weavers)) {
            setData(parsed);
            if (parsed.weavers.length > 0) {
              setSelectedWeaverId(parsed.weavers[0].id);
              setFormWeaverId(parsed.weavers[0].id);
            }
          }
        }
      } catch (e) {
        // fallback to INITIAL_DATA
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (loaded) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
    }
  }, [data, loaded]);

  const weaverStats = useMemo(() => {
    const map: Record<
      string,
      {
        warpsCount: number;
        totalWarpSarees: number;
        confirmedSarees: number;
        pendingHandoverSarees: number;
        pendingWeavingSarees: number;
        earned: number;
        paid: number;
        balance: number;
        runningWarpTotal: number;
        runningWarpDone: number;
      }
    > = {};

    data.weavers.forEach((w) => {
      const wWarps = data.warps.filter((wp) => wp.weaverId === w.id);
      const totalWarpSarees = wWarps.reduce((sum, wp) => sum + wp.totalSarees, 0);

      const confirmedSarees = data.handovers
        .filter((h) => h.weaverId === w.id && h.status === 'confirmed')
        .reduce((sum, h) => sum + h.sareesCount, 0);

      const pendingHandoverSarees = data.handovers
        .filter((h) => h.weaverId === w.id && h.status === 'pending')
        .reduce((sum, h) => sum + h.sareesCount, 0);

      const latestWarp = wWarps[wWarps.length - 1];
      const latestWarpDone = latestWarp
        ? data.handovers
            .filter((h) => h.warpId === latestWarp.id && h.status === 'confirmed')
            .reduce((sum, h) => sum + h.sareesCount, 0)
        : 0;

      const earned = confirmedSarees * w.ratePerSaree;
      const paid = data.payments
        .filter((p) => p.weaverId === w.id)
        .reduce((sum, p) => sum + p.amount, 0);

      map[w.id] = {
        warpsCount: wWarps.length,
        totalWarpSarees,
        confirmedSarees,
        pendingHandoverSarees,
        pendingWeavingSarees: Math.max(0, totalWarpSarees - confirmedSarees),
        earned,
        paid,
        balance: earned - paid,
        runningWarpTotal: latestWarp ? latestWarp.totalSarees : 0,
        runningWarpDone: latestWarpDone,
      };
    });

    return map;
  }, [data]);

  const shopTotals = useMemo(() => {
    let totalPayable = 0;
    let totalConfirmedSarees = 0;
    let totalPendingWeaving = 0;

    Object.values(weaverStats).forEach((s) => {
      totalPayable += s.balance;
      totalConfirmedSarees += s.confirmedSarees;
      totalPendingWeaving += s.pendingWeavingSarees;
    });

    const totalMaterialKg = data.materials.reduce((sum, m) => sum + m.weightKg, 0);
    const confirmedEntries = data.handovers.filter((h) => h.status === 'confirmed').length;

    return {
      totalPayable,
      totalConfirmedSarees,
      confirmedEntries,
      totalPendingWeaving,
      totalMaterialKg,
    };
  }, [weaverStats, data]);

  const activeWeaver = data.weavers.find((w) => w.id === selectedWeaverId) || data.weavers[0];
  const activeStats = activeWeaver ? weaverStats[activeWeaver.id] : null;

  const todayStr = () => {
    const d = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formatINR = (val: number) => {
    try {
      return `₹${Math.round(val).toLocaleString('en-IN')}`;
    } catch {
      return `₹${Math.round(val)}`;
    }
  };

  const handleAddWeaver = () => {
    if (!wName.trim()) return Alert.alert('Required', 'Enter weaver name');
    const newW: Weaver = {
      id: 'w_' + Date.now(),
      name: wName.trim(),
      looms: Math.max(1, parseInt(wLooms, 10) || 1),
      ratePerSaree: Math.max(0, parseInt(wRate, 10) || 1400),
    };
    setData((prev) => ({ ...prev, weavers: [...prev.weavers, newW] }));
    setWName('');
    setModalType(null);
  };

  const handleAssignWarp = () => {
    const count = parseInt(warpSarees, 10);
    if (!count || count <= 0) return Alert.alert('Invalid', 'Enter valid sarees count');
    const existingCount = data.warps.filter((w) => w.weaverId === formWeaverId).length;
    const newWarp: Warp = {
      id: 'wp_' + Date.now(),
      weaverId: formWeaverId,
      warpNumber: existingCount + 1,
      totalSarees: count,
      lotName: warpLot.trim() || `Warp #${existingCount + 1}`,
    };
    setData((prev) => ({ ...prev, warps: [...prev.warps, newWarp] }));
    setWarpLot('');
    setModalType(null);
  };

  const handleIssueMaterial = () => {
    const kg = parseFloat(matKg);
    if (!kg || kg <= 0) return Alert.alert('Invalid', 'Enter weight in kg');
    const entry: MaterialEntry = {
      id: 'm_' + Date.now(),
      weaverId: formWeaverId,
      itemName: matItem.trim() || 'Yarn / Zari',
      weightKg: kg,
      date: todayStr(),
    };
    setData((prev) => ({ ...prev, materials: [entry, ...prev.materials] }));
    setMatKg('');
    setModalType(null);
  };

  const handleRecordPayment = () => {
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) return Alert.alert('Invalid', 'Enter valid payment amount');
    const entry: PaymentEntry = {
      id: 'p_' + Date.now(),
      weaverId: formWeaverId,
      amount: amt,
      note: payNote.trim() || 'Payment',
      date: todayStr(),
    };
    setData((prev) => ({ ...prev, payments: [entry, ...prev.payments] }));
    setPayAmount('');
    setModalType(null);
  };

  const handleWeaverHandover = () => {
    if (!activeWeaver) return;
    const count = parseInt(handoverCount, 10);
    if (!count || count <= 0) return Alert.alert('Invalid', 'Enter number of sarees');
    const weaverWarps = data.warps.filter((wp) => wp.weaverId === activeWeaver.id);
    const latestWarp = weaverWarps[weaverWarps.length - 1];
    if (!latestWarp) return Alert.alert('No Warp', 'No running warp assigned yet.');

    const entry: Handover = {
      id: 'h_' + Date.now(),
      weaverId: activeWeaver.id,
      warpId: latestWarp.id,
      sareesCount: count,
      date: todayStr(),
      status: 'pending',
    };
    setData((prev) => ({ ...prev, handovers: [entry, ...prev.handovers] }));
    setHandoverCount('');
    setModalType(null);
    Alert.alert('Submitted', `${count} sarees submitted. Shop owner will verify receipt.`);
  };

  const confirmHandover = (handoverId: string) => {
    setData((prev) => ({
      ...prev,
      handovers: prev.handovers.map((h) => (h.id === handoverId ? { ...h, status: 'confirmed' } : h)),
    }));
  };

  const unlockShopView = () => {
    if (pinInput === data.shopPin) {
      setMode('shop');
      setPinInput('');
      setModalType(null);
    } else {
      Alert.alert('Wrong PIN', 'Please enter the correct Shop Owner PIN.');
    }
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {mode === 'weaver' && weaverScreen === 'payments' ? (
          <TouchableOpacity onPress={() => setWeaverScreen('home')} style={styles.backBtn}>
            <Text style={{ fontSize: 22, color: COLORS.text, fontWeight: '700' }}>←</Text>
          </TouchableOpacity>
        ) : null}
        <View style={styles.logoMark}>
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>AS</Text>
        </View>
        <Text style={styles.brandTitle} numberOfLines={1}>
          {data.shopName}
        </Text>
      </View>

      {mode === 'shop' ? (
        <TouchableOpacity
          style={styles.rolePillShop}
          onPress={() => {
            setWeaverScreen('home');
            setMode('weaver');
          }}
        >
          <Text style={styles.rolePillShopText}>Weaver Side →</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.rolePillWeaver}
          onPress={() => {
            setPinInput('');
            setModalType('pinPrompt');
          }}
        >
          <Text style={styles.rolePillWeaverText}>🔒 Shop View</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderShopLedger = () => {
    const filteredWeavers = data.weavers.filter((w) =>
      w.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    const pendingHandoversCount = data.handovers.filter((h) => h.status === 'pending').length;

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Shop Owner Ledger</Text>
        <Text style={styles.pageSubtitle}>
          Verify weaver saree handovers, assign warps, track yarn/zari material, and record payments.
        </Text>

        <View style={styles.actionGrid}>
          <TouchableOpacity style={styles.btnPrimary} onPress={() => setModalType('addWeaver')}>
            <Text style={styles.btnPrimaryText}>+ Add Weaver</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('assignWarp');
            }}
          >
            <Text style={styles.btnOutlineText}>Assign Warp</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('issueMaterial');
            }}
          >
            <Text style={styles.btnOutlineText}>+ Issue Material</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('recordPayment');
            }}
          >
            <Text style={styles.btnOutlineText}>+ Record Payment</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              setNewPin(data.shopPin);
              setModalType('settings');
            }}
          >
            <Text style={styles.btnOutlineText}>PIN & Settings</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryCell, styles.borderRight, styles.borderBottom]}>
              <Text style={styles.summaryLabel}>Balance Payable</Text>
              <Text style={[styles.summaryValue, { color: COLORS.gold }]}>
                {formatINR(shopTotals.totalPayable)}
              </Text>
              <Text style={styles.summarySub}>Across {data.weavers.length} weavers</Text>
            </View>
            <View style={[styles.summaryCell, styles.borderBottom]}>
              <Text style={styles.summaryLabel}>Confirmed Shop Sarees</Text>
              <Text style={styles.summaryValue}>{shopTotals.totalConfirmedSarees} pcs</Text>
              <Text style={styles.summarySub}>{shopTotals.confirmedEntries} handover entries</Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <View style={[styles.summaryCell, styles.borderRight]}>
              <Text style={styles.summaryLabel}>Pending Weaving Sarees</Text>
              <Text style={[styles.summaryValue, { color: COLORS.maroon }]}>
                {shopTotals.totalPendingWeaving} pcs
              </Text>
              <Text style={styles.summarySub}>Across {data.warps.length} total warps</Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryLabel}>Raw Material Issued</Text>
              <Text style={styles.summaryValue}>{shopTotals.totalMaterialKg} kg</Text>
              <Text style={styles.summarySub}>{data.materials.length} material entries</Text>
            </View>
          </View>
        </View>

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'weavers' && styles.tabBtnActive]}
            onPress={() => setShopTab('weavers')}
          >
            <Text style={[styles.tabText, shopTab === 'weavers' && styles.tabTextActive]}>
              Weavers ({data.weavers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'handovers' && styles.tabBtnActive]}
            onPress={() => setShopTab('handovers')}
          >
            <Text style={[styles.tabText, shopTab === 'handovers' && styles.tabTextActive]}>
              Handovers ({pendingHandoversCount > 0 ? `${pendingHandoversCount} new` : data.handovers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'materials' && styles.tabBtnActive]}
            onPress={() => setShopTab('materials')}
          >
            <Text style={[styles.tabText, shopTab === 'materials' && styles.tabTextActive]}>
              Materials ({data.materials.length})
            </Text>
          </TouchableOpacity>
        </View>

        {shopTab === 'weavers' && (
          <>
            <View style={styles.searchBox}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search weaver..."
                placeholderTextColor={COLORS.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={styles.tableCard}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1.5 }]}>Weaver & Looms</Text>
                <Text style={[styles.th, { flex: 0.7, textAlign: 'center' }]}>Warps</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'center' }]}>Running</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Recd./Total</Text>
              </View>

              {filteredWeavers.map((w) => {
                const st = weaverStats[w.id];
                return (
                  <TouchableOpacity
                    key={w.id}
                    style={styles.tableRow}
                    onPress={() => {
                      setSelectedWeaverId(w.id);
                      setWeaverScreen('home');
                      setMode('weaver');
                    }}
                  >
                    <View style={{ flex: 1.5 }}>
                      <Text style={styles.weaverRowName}>{w.name}</Text>
                      <Text style={styles.weaverRowSub}>
                        {w.looms} · {formatINR(w.ratePerSaree)}/saree
                      </Text>
                    </View>
                    <Text style={[styles.td, { flex: 0.7, textAlign: 'center', fontWeight: '700' }]}>
                      {st?.warpsCount || 0}
                    </Text>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={styles.td}>
                        {st?.runningWarpDone || 0}/{st?.runningWarpTotal || 0}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.gold, fontWeight: '600' }}>
                        {Math.max(0, (st?.runningWarpTotal || 0) - (st?.runningWarpDone || 0))} bal
                      </Text>
                    </View>
                    <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: '600' }]}>
                      {st?.confirmedSarees || 0} / {st?.totalWarpSarees || 0}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {shopTab === 'handovers' && (
          <View style={styles.listCard}>
            {data.handovers.length === 0 ? (
              <Text style={styles.emptyText}>No saree handover entries yet.</Text>
            ) : (
              data.handovers.map((h) => {
                const w = data.weavers.find((x) => x.id === h.weaverId);
                return (
                  <View key={h.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listTitle}>
                        {w?.name || 'Weaver'} • {h.sareesCount} Sarees
                      </Text>
                      <Text style={styles.listSub}>{h.date}</Text>
                    </View>
                    {h.status === 'pending' ? (
                      <TouchableOpacity style={styles.verifyBtn} onPress={() => confirmHandover(h.id)}>
                        <Text style={styles.verifyBtnText}>Verify Receipt</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.confirmedBadge}>
                        <Text style={styles.confirmedBadgeText}>Confirmed</Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}

        {shopTab === 'materials' && (
          <View style={styles.listCard}>
            {data.materials.length === 0 ? (
              <Text style={styles.emptyText}>No raw material entries recorded yet.</Text>
            ) : (
              data.materials.map((m) => {
                const w = data.weavers.find((x) => x.id === m.weaverId);
                return (
                  <View key={m.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listTitle}>
                        {m.itemName} ({m.weightKg} kg)
                      </Text>
                      <Text style={styles.listSub}>
                        Issued to {w?.name || 'Weaver'} on {m.date}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    );
  };

  const renderWeaverHome = () => {
    if (!activeWeaver || !activeStats) return null;
    const weaverWarps = data.warps.filter((wp) => wp.weaverId === activeWeaver.id);
    const latestWarp = weaverWarps[weaverWarps.length - 1];

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.card} onPress={() => setModalType('switchWeaver')}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={styles.weaverBigName}>{activeWeaver.name}</Text>
              <Text style={styles.weaverSub}>
                Weaver Account · {activeWeaver.looms} Loom(s) (Tap to switch)
              </Text>
            </View>
            <Text style={{ fontSize: 18, color: COLORS.muted }}>▾</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.twoColRow}>
          <View style={{ flex: 1, gap: 12 }}>
            <View style={[styles.card, { alignItems: 'center', paddingVertical: 20 }]}>
              <Text style={styles.cardSmallLabel}>Total Warps</Text>
              <Text style={styles.bigStatNumber}>{activeStats.warpsCount}</Text>
              <Text style={styles.mutedSmall}>{activeStats.totalWarpSarees} total sarees</Text>
            </View>

            <TouchableOpacity style={styles.card} onPress={() => setWeaverScreen('payments')}>
              <View style={styles.rupeeBadge}>
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>₹</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.paymentLinkTitle}>Payment{'\n'}Details</Text>
                <Text style={{ fontSize: 20, color: COLORS.muted }}>›</Text>
              </View>
              <Text style={[styles.mutedSmall, { marginTop: 4 }]}>Tap to open</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.card, { flex: 1, justifyContent: 'space-between' }]}>
            <Text style={styles.runningTitle}>
              Running Warp <Text style={{ color: COLORS.muted }}>#{latestWarp?.warpNumber || 0}</Text>
            </Text>

            <View style={styles.runningStatBlock}>
              <Text style={styles.mutedSmall}>Total Sarees</Text>
              <Text style={styles.runningBigNum}>{activeStats.runningWarpTotal}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.runningStatBlock}>
              <Text style={styles.mutedSmall}>Handover Sarees to Shop</Text>
              <Text style={styles.runningBigNum}>{activeStats.runningWarpDone}</Text>
            </View>

            <View style={styles.balanceGoldBox}>
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '600' }}>Balance{'\n'}Sarees</Text>
              <Text style={{ color: '#FFF', fontSize: 22, fontWeight: '700' }}>
                {Math.max(0, activeStats.runningWarpTotal - activeStats.runningWarpDone)}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.bigHandoverBtn} onPress={() => setModalType('handoverEntry')}>
          <Text style={styles.bigHandoverTitle}>+ New Entry</Text>
          <Text style={styles.bigHandoverSub}>Handover Sarees to Shop</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  const renderWeaverPayments = () => {
    if (!activeWeaver || !activeStats) return null;
    const myPayments = data.payments.filter((p) => p.weaverId === activeWeaver.id);

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.pageTitle}>Payment Details</Text>
          <Text style={[styles.mutedSmall, { marginBottom: 16 }]}>{activeWeaver.name}</Text>

          <View style={styles.paymentTopStats}>
            <View style={styles.paymentStatCol}>
              <Text style={styles.mutedSmall}>Total Warps</Text>
              <Text style={styles.paymentStatVal}>{activeStats.warpsCount}</Text>
            </View>
            <View style={[styles.paymentStatCol, styles.borderLeft, styles.borderRight]}>
              <Text style={styles.mutedSmall}>Total Sarees</Text>
              <Text style={styles.paymentStatVal}>{activeStats.totalWarpSarees}</Text>
            </View>
            <View style={styles.paymentStatCol}>
              <Text style={styles.mutedSmall}>Pending Weaving</Text>
              <Text style={[styles.paymentStatVal, { color: COLORS.gold }]}>
                {activeStats.pendingWeavingSarees}
              </Text>
              <Text style={styles.mutedSmall}>Sarees</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment</Text>
          <View style={styles.payRow}>
            <View>
              <Text style={styles.payLabel}>Total Sarees Received (Shop)</Text>
              <Text style={styles.mutedSmall}>
                {activeStats.confirmedSarees} × {formatINR(activeWeaver.ratePerSaree)}
              </Text>
            </View>
            <Text style={styles.payAmount}>{formatINR(activeStats.earned)}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.payRow}>
            <Text style={styles.payLabel}>Payment Received</Text>
            <Text style={[styles.payAmount, { color: COLORS.green }]}>{formatINR(activeStats.paid)}</Text>
          </View>

          <View style={styles.balanceBanner}>
            <Text style={styles.balanceBannerText}>Balance</Text>
            <Text style={styles.balanceBannerAmount}>{formatINR(activeStats.balance)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Payments</Text>
          {myPayments.length === 0 ? (
            <Text style={styles.emptyText}>No payments recorded for {activeWeaver.name} yet.</Text>
          ) : (
            myPayments.map((p) => (
              <View key={p.id} style={styles.listRow}>
                <View>
                  <Text style={styles.listTitle}>{p.note}</Text>
                  <Text style={styles.listSub}>{p.date}</Text>
                </View>
                <Text style={[styles.payAmount, { color: COLORS.green }]}>{formatINR(p.amount)}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    );
  };

  const renderWeaverPicker = () => (
    <View style={styles.pickerRow}>
      {data.weavers.map((w) => (
        <TouchableOpacity
          key={w.id}
          style={[styles.pickerChip, formWeaverId === w.id && styles.pickerChipActive]}
          onPress={() => setFormWeaverId(w.id)}
        >
          <Text style={[styles.pickerChipText, formWeaverId === w.id && { color: '#FFF' }]}>{w.name}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.bg} />
      {renderHeader()}
      {mode === 'shop'
        ? renderShopLedger()
        : weaverScreen === 'home'
        ? renderWeaverHome()
        : renderWeaverPayments()}

      <Modal visible={modalType !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {modalType === 'addWeaver' && (
              <>
                <Text style={styles.modalTitle}>Add New Weaver</Text>
                <Text style={styles.inputLabel}>Weaver Name</Text>
                <TextInput style={styles.input} value={wName} onChangeText={setWName} placeholder="e.g., Ramesh" />
                <Text style={styles.inputLabel}>Number of Looms</Text>
                <TextInput style={styles.input} value={wLooms} onChangeText={setWLooms} keyboardType="numeric" />
                <Text style={styles.inputLabel}>Rate per Saree (₹)</Text>
                <TextInput style={styles.input} value={wRate} onChangeText={setWRate} keyboardType="numeric" />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={handleAddWeaver}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Save Weaver</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'assignWarp' && (
              <>
                <Text style={styles.modalTitle}>Assign New Warp</Text>
                <Text style={styles.inputLabel}>Select Weaver</Text>
                {renderWeaverPicker()}
                <Text style={styles.inputLabel}>Total Sarees in Warp</Text>
                <TextInput style={styles.input} value={warpSarees} onChangeText={setWarpSarees} keyboardType="numeric" />
                <Text style={styles.inputLabel}>Lot / Design Name</Text>
                <TextInput style={styles.input} value={warpLot} onChangeText={setWarpLot} placeholder="Optional" />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={handleAssignWarp}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Assign Warp</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'issueMaterial' && (
              <>
                <Text style={styles.modalTitle}>Issue Yarn / Zari Material</Text>
                <Text style={styles.inputLabel}>Select Weaver</Text>
                {renderWeaverPicker()}
                <Text style={styles.inputLabel}>Material Name</Text>
                <TextInput style={styles.input} value={matItem} onChangeText={setMatItem} />
                <Text style={styles.inputLabel}>Weight (kg)</Text>
                <TextInput style={styles.input} value={matKg} onChangeText={setMatKg} keyboardType="numeric" placeholder="e.g., 2.5" />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={handleIssueMaterial}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Issue</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'recordPayment' && (
              <>
                <Text style={styles.modalTitle}>Record Payment</Text>
                <Text style={styles.inputLabel}>Select Weaver</Text>
                {renderWeaverPicker()}
                <Text style={styles.inputLabel}>Amount (₹)</Text>
                <TextInput style={styles.input} value={payAmount} onChangeText={setPayAmount} keyboardType="numeric" placeholder="e.g., 5000" />
                <Text style={styles.inputLabel}>Note</Text>
                <TextInput style={styles.input} value={payNote} onChangeText={setPayNote} />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={handleRecordPayment}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Save Payment</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'handoverEntry' && (
              <>
                <Text style={styles.modalTitle}>Handover Sarees to Shop</Text>
                <Text style={styles.inputLabel}>How many sarees completed?</Text>
                <TextInput
                  style={styles.input}
                  value={handoverCount}
                  onChangeText={setHandoverCount}
                  keyboardType="numeric"
                  placeholder="e.g., 4"
                />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={handleWeaverHandover}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Submit Handover</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'pinPrompt' && (
              <>
                <Text style={styles.modalTitle}>Enter Shop Owner PIN</Text>
                <TextInput
                  style={styles.input}
                  value={pinInput}
                  onChangeText={setPinInput}
                  keyboardType="numeric"
                  secureTextEntry
                  placeholder="Default PIN: 1234"
                />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalSave} onPress={unlockShopView}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Unlock</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'settings' && (
              <>
                <Text style={styles.modalTitle}>PIN & Settings</Text>
                <Text style={styles.inputLabel}>Shop Owner PIN</Text>
                <TextInput style={styles.input} value={newPin} onChangeText={setNewPin} keyboardType="numeric" />
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setModalType(null)}>
                    <Text>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalSave}
                    onPress={() => {
                      if (newPin.length >= 4) {
                        setData((prev) => ({ ...prev, shopPin: newPin }));
                        setModalType(null);
                      } else {
                        Alert.alert('PIN', 'Enter at least 4 digits');
                      }
                    }}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>Update PIN</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {modalType === 'switchWeaver' && (
              <>
                <Text style={styles.modalTitle}>Select Your Account</Text>
                {data.weavers.map((w) => (
                  <TouchableOpacity
                    key={w.id}
                    style={[styles.listRow, { paddingVertical: 14 }]}
                    onPress={() => {
                      setSelectedWeaverId(w.id);
                      setModalType(null);
                    }}
                  >
                    <Text style={styles.listTitle}>{w.name}</Text>
                    {selectedWeaverId === w.id && (
                      <Text style={{ color: COLORS.maroon, fontWeight: '800' }}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.modalCancel, { marginTop: 10, alignSelf: 'flex-end' }]}
                  onPress={() => setModalType(null)}
                >
                  <Text>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AvvariSilksApp />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 44,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  backBtn: { marginRight: 10, paddingHorizontal: 4 },
  logoMark: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  brandTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  rolePillShop: {
    backgroundColor: COLORS.maroonLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  rolePillShopText: { color: COLORS.maroon, fontWeight: '600', fontSize: 13 },
  rolePillWeaver: {
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFF',
  },
  rolePillWeaverText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },

  scrollContent: { padding: 16, paddingBottom: 40 },
  pageTitle: { fontSize: 26, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  pageSubtitle: { fontSize: 13, color: COLORS.muted, marginBottom: 16, lineHeight: 19 },

  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  btnPrimary: {
    backgroundColor: COLORS.maroon,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  btnPrimaryText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  btnOutline: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  btnOutlineText: { color: COLORS.text, fontWeight: '600', fontSize: 14 },

  summaryCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
    overflow: 'hidden',
  },
  summaryRow: { flexDirection: 'row' },
  summaryCell: { flex: 1, padding: 16 },
  borderRight: { borderRightWidth: 1, borderRightColor: COLORS.border },
  borderLeft: { borderLeftWidth: 1, borderLeftColor: COLORS.border },
  borderBottom: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  summaryLabel: { fontSize: 13, color: COLORS.muted, marginBottom: 8 },
  summaryValue: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  summarySub: { fontSize: 12, color: COLORS.muted, marginTop: 4 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ECE7E0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 },
  tabBtnActive: { backgroundColor: '#FFF' },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  tabTextActive: { color: COLORS.text },

  searchBox: {
    backgroundColor: '#FFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 14,
    height: 44,
    justifyContent: 'center',
  },
  searchInput: { color: COLORS.text },

  tableCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#FAF8F5',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  th: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  weaverRowName: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  weaverRowSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  td: { fontSize: 14, color: COLORS.text },

  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 14,
  },
  weaverBigName: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  weaverSub: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  twoColRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  cardSmallLabel: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  bigStatNumber: { fontSize: 34, fontWeight: '800', color: COLORS.text, marginVertical: 6 },
  mutedSmall: { fontSize: 12, color: COLORS.muted },

  rupeeBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  paymentLinkTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },

  runningTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 10 },
  runningStatBlock: { paddingVertical: 6 },
  runningBigNum: { fontSize: 26, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 10 },
  balanceGoldBox: {
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },

  bigHandoverBtn: {
    backgroundColor: COLORS.maroon,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigHandoverTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  bigHandoverSub: { color: '#EAD6DC', fontSize: 12, marginTop: 3 },

  paymentTopStats: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 14 },
  paymentStatCol: { flex: 1, alignItems: 'center' },
  paymentStatVal: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  payLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  payAmount: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  balanceBanner: {
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  balanceBannerText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  balanceBannerAmount: { color: '#FFF', fontSize: 20, fontWeight: '800' },

  listCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  listTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  listSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  emptyText: { textAlign: 'center', color: COLORS.muted, paddingVertical: 16, fontSize: 13 },

  verifyBtn: { backgroundColor: COLORS.maroon, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  verifyBtnText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  confirmedBadge: { backgroundColor: '#E5F5EC', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  confirmedBadgeText: { color: COLORS.green, fontSize: 12, fontWeight: '700' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginBottom: 14 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: COLORS.muted, marginBottom: 5, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 18 },
  modalCancel: { paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center' },
  modalSave: { backgroundColor: COLORS.maroon, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  pickerChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pickerChipActive: { backgroundColor: COLORS.maroon, borderColor: COLORS.maroon },
  pickerChipText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
});
