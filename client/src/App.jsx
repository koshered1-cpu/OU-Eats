import React, { useEffect, useState } from 'react';
import FunLoader from './components/FunLoader';

const API_BASE = (import.meta.env.VITE_API_URL || (typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? 'https://ou-eats.onrender.com' : 'http://localhost:5000')).replace(/\/$/, '');

const App = () => {
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRest, setSelectedRest] = useState(null);
  const [menu, setMenu] = useState([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [isHe, setIsHe] = useState(false);
  const [activeTab, setActiveTab] = useState('menu'); // 'menu' | 'booking' | 'order'
  const [filterKind, setFilterKind] = useState('all'); // 'all' | 'restaurant' | 'hotel'
  const [imgErrors, setImgErrors] = useState({});

  // Customer Auth State (persisted in localStorage)
  const [customer, setCustomer] = useState(() => {
    try {
      const saved = localStorage.getItem('ou_eats_customer');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authStep, setAuthStep] = useState('identifier'); // 'identifier' | 'verify'
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState('');
  const [authProfile, setAuthProfile] = useState({
    fullName: '',
    email: '',
    phone: '',
    defaultAddress: ''
  });
  const [authError, setAuthError] = useState('');

  // Native Cart State (for delivery/pickup orders)
  const [cart, setCart] = useState([]);
  const [orderForm, setOrderForm] = useState({
    fulfillmentType: 'delivery',
    customerName: '',
    phone: '',
    email: '',
    address: '',
    notes: ''
  });
  const [orderConfirmation, setOrderConfirmation] = useState(null);

  // Native Table Reservation Form State
  const [tableForm, setTableForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: '20:00',
    guests: 2,
    seating: 'Indoor',
    guestName: '',
    phone: '',
    email: '',
    notes: ''
  });
  const [tableConfirmation, setTableConfirmation] = useState(null);

  // Native Hotel Room & Meals Reservation Form State
  const [roomForm, setRoomForm] = useState({
    bookingMode: 'room_and_meals', // 'room_and_meals' | 'meals_only'
    roomId: '',
    checkIn: new Date().toISOString().split('T')[0],
    checkOut: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    adults: 2,
    children: 0,
    mealPlan: 'Bed & Breakfast',
    guestName: '',
    phone: '',
    email: '',
    notes: ''
  });
  const [roomConfirmation, setRoomConfirmation] = useState(null);

  // Activity Drawer ("My Bookings & Orders")
  const [showActivity, setShowActivity] = useState(false);
  const [activity, setActivity] = useState({
    tableReservations: [],
    roomReservations: [],
    orders: []
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Partner / Vendor Onboarding Modal State
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [partnerForm, setPartnerForm] = useState({
    establishmentType: 'Restaurant',
    establishmentName: '',
    contactName: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    currentCertifier: ''
  });
  const [partnerConfirmation, setPartnerConfirmation] = useState(null);
  const [partnerError, setPartnerError] = useState('');

  // Sync logged-in customer details into forms
  useEffect(() => {
    if (customer) {
      localStorage.setItem('ou_eats_customer', JSON.stringify(customer));
      setTableForm(prev => ({
        ...prev,
        guestName: customer.fullName || prev.guestName,
        phone: customer.phone || prev.phone,
        email: customer.email || prev.email
      }));
      setRoomForm(prev => ({
        ...prev,
        guestName: customer.fullName || prev.guestName,
        phone: customer.phone || prev.phone,
        email: customer.email || prev.email
      }));
      setOrderForm(prev => ({
        ...prev,
        customerName: customer.fullName || prev.customerName,
        phone: customer.phone || prev.phone,
        email: customer.email || prev.email,
        address: customer.defaultAddress || prev.address
      }));
    } else {
      localStorage.removeItem('ou_eats_customer');
    }
    fetchActivity(customer);
  }, [customer]);

  const refreshRestaurants = (showLoader = false) => {
    if (showLoader) setLoadingListings(true);
    fetch(`${API_BASE}/api/restaurants`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setRestaurants(data); })
      .catch(err => console.error("Could not reach server:", err))
      .finally(() => { if (showLoader) setLoadingListings(false); });
  };

  useEffect(() => {
    refreshRestaurants(true);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') refreshRestaurants(false);
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, []);

  const fetchActivity = async (activeCust = customer) => {
    try {
      const params = new URLSearchParams();
      if (activeCust?.email) params.set('email', activeCust.email);
      if (activeCust?.phone) params.set('phone', activeCust.phone);
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`${API_BASE}/api/activity${query}`);
      const data = await res.json();
      setActivity(data);
    } catch (err) {
      console.error("Error fetching activity:", err);
    }
  };

  // Auth handlers
  const handleRequestCode = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/request-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: authIdentifier })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthError(data.message || 'Could not send code.');
      } else {
        setDemoCodeHint(data.demoCode || '');
        setAuthCode(data.demoCode || '');
        const isEmail = authIdentifier.includes('@');
        setAuthProfile(prev => ({
          ...prev,
          email: isEmail ? authIdentifier.trim() : prev.email,
          phone: !isEmail ? authIdentifier.trim() : prev.phone
        }));
        setAuthStep('verify');
      }
    } catch {
      setAuthError('Server error requesting verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: authIdentifier,
          code: authCode,
          ...authProfile
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthError(data.message || 'Invalid code.');
      } else {
        setCustomer(data.customer);
        setShowAuthModal(false);
        setAuthStep('identifier');
        setAuthCode('');
        setDemoCodeHint('');
      }
    } catch {
      setAuthError('Server error verifying login.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    setCustomer(null);
  };

  const openModal = async (rest, tab = 'menu') => {
    setSelectedRest(rest);
    setActiveTab(tab);
    setMenu([]);
    setCart([]);
    setFormError('');
    setTableConfirmation(null);
    setRoomConfirmation(null);
    setOrderConfirmation(null);
    setLoadingMenu(true);

    try {
      const res = await fetch(`${API_BASE}/api/menu/${rest.id}`);
      const data = await res.json();
      setMenu(data);
      if (rest.kind === 'hotel') {
        const firstRoom = data.find(i => i.category === 'Rooms & Suites');
        setRoomForm(prev => ({ ...prev, roomId: firstRoom ? firstRoom._id : '' }));
      }
    } catch (err) {
      console.error("Error loading menu:", err);
    } finally {
      setLoadingMenu(false);
    }
  };

  // Cart helpers
  const addToCart = (item) => {
    setCart(prev => {
      const existing = prev.find(c => c._id === item._id);
      if (existing) {
        return prev.map(c => c._id === item._id ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const updateCartQty = (id, delta) => {
    setCart(prev =>
      prev
        .map(c => c._id === id ? { ...c, qty: c.qty + delta } : c)
        .filter(c => c.qty > 0)
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  // Submit Table Reservation
  const submitTableReservation = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/reservations/table`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...tableForm, restaurantId: selectedRest.id })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.message || 'Could not complete reservation.');
      } else {
        setTableConfirmation(data.booking);
        fetchActivity();
      }
    } catch {
      setFormError('Server error while submitting reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Hotel Room / Meals Reservation
  const submitRoomReservation = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/reservations/room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...roomForm, hotelId: selectedRest.id })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.message || 'Could not complete reservation.');
      } else {
        setRoomConfirmation(data.reservation);
        fetchActivity();
      }
    } catch {
      setFormError('Server error while submitting booking.');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Food Delivery / Pickup Order
  const submitFoodOrder = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: selectedRest.id,
          ...orderForm,
          items: cart
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.message || 'Could not place order.');
      } else {
        setOrderConfirmation(data.order);
        setCart([]);
        fetchActivity();
      }
    } catch {
      setFormError('Server error while placing order.');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Establishment Onboarding Inquiry
  const submitPartnerInquiry = async (e) => {
    e.preventDefault();
    setPartnerError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/partners/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partnerForm)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPartnerError(data.message || 'Could not submit inquiry.');
      } else {
        setPartnerConfirmation(data.inquiry);
        setPartnerForm({
          establishmentType: 'Restaurant',
          establishmentName: '',
          contactName: '',
          phone: '',
          email: '',
          address: '',
          city: '',
          currentCertifier: ''
        });
      }
    } catch {
      setPartnerError('Server error while submitting inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredListings = restaurants.filter(item =>
    filterKind === 'all' ? true : item.kind === filterKind
  );

  const totalActivityCount =
    activity.tableReservations.length +
    activity.roomReservations.length +
    activity.orders.length;

  const categories = [
    "Rooms & Suites",
    "Hotel Dining & Meals",
    "Tasting Tables",
    "Starters",
    "Appetizers",
    "Pizzas",
    "96-Hour Specials",
    "Focaccias & Pastries",
    "Greens n' Things",
    "Salads",
    "Saladas da Casa",
    "Handhelds",
    "Chefs Table",
    "Pits & Smoker",
    "Main Courses",
    "Entrees",
    "Mains",
    "Additional Mains",
    "Pastas & Sandwiches",
    "Sandwiches & Burgers",
    "Platters",
    "Sides",
    "Desserts",
    "Sweet Tooth",
    "Cocktails",
    "Cocktails & Drinks",
    "Wine List",
    "Hard Stuff",
    "Beer & Drinks"
  ];

  const categoryLabelsHe = {
    "Rooms & Suites": "חדרים וסוויטות",
    "Hotel Dining & Meals": "ארוחות וחבילות אירוח",
    "Tasting Tables": "שולחנות טעימות (אספטו קורידו)",
    Starters: "ראשונות",
    Appetizers: "ראשונות",
    Pizzas: "פיצות",
    "96-Hour Specials": "ספיישלים (בצק 96 שעות)",
    "Focaccias & Pastries": "פוקצ'ות, מלוואח וזיווה",
    "Greens n' Things": "סלטים ופוקצ'ות",
    Salads: "סלטים שלנו",
    "Saladas da Casa": "סלדות דה קאסה (סלטים ולחם)",
    Handhelds: "המבורגרים וכריכים (Handhelds)",
    "Chefs Table": "שולחן השף (Chef's Table)",
    "Pits & Smoker": "מהמעשנה (לפי משקל)",
    "Main Courses": "עיקריות",
    Entrees: "עיקריות וסטייקים",
    Mains: "עיקריות",
    "Additional Mains": "מנות עיקריות נוספות",
    "Pastas & Sandwiches": "פסטות, ג'בטות וטוסטים",
    "Sandwiches & Burgers": "סנדוויצ'ים והמבורגרים",
    Platters: "פלטות שף",
    Sides: "תוספות",
    Desserts: "קינוחים",
    "Sweet Tooth": "מתוקים (Sweet Tooth)",
    Cocktails: "קוקטיילים",
    "Cocktails & Drinks": "קוקטיילים ושתייה",
    "Wine List": "תפריט יינות",
    "Hard Stuff": "אלכוהול (Hard Stuff)",
    "Beer & Drinks": "בירות, שתייה קלה וחמה"
  };

  return (
    <div className={`min-h-screen bg-gray-50 ${isHe ? 'text-right' : 'text-left'}`} dir={isHe ? 'rtl' : 'ltr'}>
      {/* NAVBAR */}
      <nav className="bg-white p-4 shadow-md flex flex-wrap gap-3 justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            className="h-10 w-10 rounded-xl object-contain"
            alt="OU Eats Logo"
          />
          <h1 className="text-xl font-bold text-green-700 tracking-tight">OU EATS ISRAEL</h1>
        </div>

        {/* FILTER PILLS */}
        <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-full">
          <button
            onClick={() => setFilterKind('all')}
            className={`px-3.5 py-1 rounded-full text-xs font-bold transition ${filterKind === 'all' ? 'bg-green-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            {isHe ? 'הכל' : 'All'} ({restaurants.length})
          </button>
          <button
            onClick={() => setFilterKind('restaurant')}
            className={`px-3.5 py-1 rounded-full text-xs font-bold transition ${filterKind === 'restaurant' ? 'bg-green-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            {isHe ? 'מסעדות' : 'Restaurants'} ({restaurants.filter(r => r.kind === 'restaurant').length})
          </button>
          <button
            onClick={() => setFilterKind('hotel')}
            className={`px-3.5 py-1 rounded-full text-xs font-bold transition ${filterKind === 'hotel' ? 'bg-green-700 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            {isHe ? 'מלונות' : 'Hotels'} ({restaurants.filter(r => r.kind === 'hotel').length})
          </button>
        </div>

        {/* AUTH + ACTIVITY + LANGUAGE */}
        <div className="flex items-center gap-2">
          {customer ? (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              <span className="text-xs font-bold text-emerald-900">
                {customer.fullName || customer.email || customer.phone}
              </span>
              <button
                onClick={handleLogout}
                className="text-[11px] text-emerald-700 underline hover:text-emerald-950 font-semibold"
              >
                {isHe ? 'התנתק' : 'Logout'}
              </button>
            </div>
          ) : (
            <button
              onClick={() => { setShowAuthModal(true); setAuthError(''); setAuthStep('identifier'); }}
              className="bg-green-700 text-white px-4 py-1.5 rounded-full font-bold hover:bg-green-800 transition text-xs"
            >
              {isHe ? 'התחברות (אימייל / טלפון)' : 'Login (Email / Phone)'}
            </button>
          )}

          <button
            onClick={() => { fetchActivity(); setShowActivity(true); }}
            className="bg-green-50 text-green-800 border border-green-200 px-3.5 py-1.5 rounded-full font-bold hover:bg-green-100 transition text-xs"
          >
            {isHe ? `ההזמנות שלי (${totalActivityCount})` : `My Bookings (${totalActivityCount})`}
          </button>

          <button
            onClick={() => setIsHe(!isHe)}
            className="bg-gray-100 px-3.5 py-1.5 rounded-full font-bold border border-gray-200 hover:bg-gray-200 transition text-xs"
          >
            {isHe ? 'English' : 'עברית'}
          </button>
        </div>
      </nav>

      {/* LISTINGS GRID */}
      {loadingListings ? (
        <div className="max-w-6xl mx-auto p-12">
          <FunLoader label={isHe ? 'טוען מסעדות ומלונות...' : 'Loading OU Eats Israel...'} />
        </div>
      ) : (
        <main className="max-w-6xl mx-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-8">
          {filteredListings.map(rest => {
            const isHotel = rest.kind === 'hotel';
            const hasBooking = rest.serviceMode === 'booking' || rest.serviceMode === 'both';
            const hasDelivery = rest.serviceMode === 'delivery' || rest.serviceMode === 'both';

            return (
              <div
                key={rest.id}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-xl transition-shadow flex flex-col justify-between"
              >
                <div>
                  {rest.banner && !imgErrors[rest.id] ? (
                    <img
                      src={rest.banner}
                      onError={() => setImgErrors(prev => ({ ...prev, [rest.id]: true }))}
                      className={`h-40 w-full object-contain p-4 ${rest.id === 8 ? 'bg-slate-800' : 'bg-gray-50'}`}
                      alt={rest.name}
                    />
                  ) : (
                    <div className="h-40 w-full bg-gradient-to-br from-green-700 to-green-900 flex flex-col items-center justify-center p-4 text-white text-center">
                      <span className="text-xl font-black tracking-wider uppercase">{rest.name}</span>
                      <span className="text-xs text-green-200 mt-1">{rest.location}</span>
                    </div>
                  )}

                  <div className="p-5 pb-0">
                    <div className="flex justify-between items-start gap-2 mb-1">
                      <h2 className="text-xl font-bold text-gray-900">{rest.name}</h2>
                      {rest.type && (
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                            isHotel
                              ? 'bg-purple-50 text-purple-700'
                              : rest.type === 'Meat'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {isHotel ? (isHe ? 'מלון' : 'Hotel') : rest.type}
                        </span>
                      )}
                    </div>
                    <p className="text-gray-500 text-sm mb-5">{rest.location}</p>
                  </div>
                </div>

                {/* CARD BUTTONS — IN-SITE */}
                <div className="p-5 pt-0 flex flex-col gap-2">
                  {isHotel ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => openModal(rest, 'menu')}
                        className="flex-1 bg-green-600 text-white py-2.5 rounded-lg font-bold hover:bg-green-700 transition text-sm"
                      >
                        {isHe ? 'חדרים וארוחות' : 'Rooms & Meals'}
                      </button>
                      <button
                        onClick={() => openModal(rest, 'booking')}
                        className="flex-1 bg-purple-600 text-white py-2.5 rounded-lg font-bold hover:bg-purple-700 transition text-sm"
                      >
                        {isHe ? 'הזמן חדר / ארוחות' : 'Reserve Room / Meals'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <button
                          onClick={() => openModal(rest, 'menu')}
                          className="flex-1 bg-green-600 text-white py-2.5 rounded-lg font-bold hover:bg-green-700 transition text-sm"
                        >
                          {isHe ? 'תפריט' : 'View Menu'}
                        </button>

                        {hasBooking && (
                          <button
                            onClick={() => openModal(rest, 'booking')}
                            className="flex-1 bg-blue-50 text-blue-700 py-2.5 rounded-lg font-bold hover:bg-blue-100 transition text-sm"
                          >
                            {isHe ? 'הזמן שולחן' : 'Book a Table'}
                          </button>
                        )}

                        {!hasBooking && hasDelivery && (
                          <button
                            onClick={() => openModal(rest, 'menu')}
                            className="flex-1 bg-amber-500 text-white py-2.5 rounded-lg font-bold hover:bg-amber-600 transition text-sm"
                          >
                            {isHe ? 'הזמן משלוח' : 'Order Delivery'}
                          </button>
                        )}
                      </div>

                      {hasBooking && hasDelivery && (
                        <button
                          onClick={() => openModal(rest, 'menu')}
                          className="w-full bg-amber-50 text-amber-800 border border-amber-200 py-2 rounded-lg font-bold hover:bg-amber-100 transition text-sm"
                        >
                          {isHe ? 'הזמן משלוח / טייק אווי' : 'Order Delivery'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </main>
      )}

      {/* BOTTOM VENDOR ONBOARDING CALLOUT */}
      <footer className="max-w-6xl mx-auto px-6 pb-12 pt-4">
        <div className="bg-gradient-to-r from-green-800 to-emerald-700 rounded-3xl p-8 text-white shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 text-center md:text-start">
            <h2 className="text-xl md:text-2xl font-black tracking-tight">
              {isHe
                ? 'בעלי מסעדה או מלון בישראל?'
                : 'Own or Manage an Establishment in Israel?'}
            </h2>
            <p className="text-sm text-green-100 max-w-2xl">
              {isHe
                ? 'אם יש לכם מסעדה או מלון בישראל שתרצו לצרף לרשת ההולכת וגדלה שלנו, לחצו כאן ליצירת קשר.'
                : 'If you have an establishment in Israel that you would like to add to our growing network, click here to get in touch.'}
            </p>
          </div>
          <button
            onClick={() => {
              setPartnerConfirmation(null);
              setPartnerError('');
              setShowPartnerModal(true);
            }}
            className="bg-white text-green-900 font-black px-6 py-3.5 rounded-2xl shadow-md hover:bg-green-50 transition text-sm whitespace-nowrap"
          >
            {isHe ? 'לחצו כאן ליצירת קשר' : 'Click Here to Get in Touch'}
          </button>
        </div>
      </footer>

      {/* ============================================================ */}
      {/* CUSTOMER LOGIN MODAL (EMAIL OR PHONE)                        */}
      {/* ============================================================ */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[70] backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 relative shadow-2xl space-y-5">
            <button
              onClick={() => setShowAuthModal(false)}
              className="absolute top-4 right-5 text-3xl text-gray-400 hover:text-gray-700 leading-none"
              aria-label="Close"
            >
              &times;
            </button>

            <div className="text-center">
              <h2 className="text-2xl font-black text-green-700">
                {isHe ? 'התחברות לאזור האישי' : 'Customer Login'}
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                {isHe
                  ? 'התחבר עם אימייל או מספר טלפון להזמנת שולחנות, משלוחים וחדרים'
                  : 'Sign in with your email or phone number to book tables, deliveries, and hotel stays'}
              </p>
            </div>

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                {authError}
              </div>
            )}

            {authStep === 'identifier' ? (
              <form onSubmit={handleRequestCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'כתובת אימייל או מספר טלפון *' : 'Email Address or Phone Number *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isHe ? 'name@example.com או 050-0000000' : 'name@example.com or +972-50-0000000'}
                    value={authIdentifier}
                    onChange={(e) => setAuthIdentifier(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-green-600 text-white py-3 rounded-xl font-bold hover:bg-green-700 transition disabled:opacity-50"
                >
                  {submitting
                    ? (isHe ? 'שולח קוד...' : 'Sending Code...')
                    : (isHe ? 'שלח קוד אימות' : 'Send Verification Code')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-3.5">
                {demoCodeHint && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs p-3 rounded-xl flex justify-between items-center">
                    <span>{isHe ? 'קוד אימות (מצב הדגמה):' : 'Verification Code (Dev Mode):'}</span>
                    <span className="font-mono font-black text-base">{demoCodeHint}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'קוד אימות (6 ספרות) *' : '6-Digit Verification Code *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={authCode}
                    onChange={(e) => setAuthCode(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm font-mono tracking-widest focus:outline-none focus:border-green-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'שם מלא' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    placeholder={isHe ? 'ישראל ישראלי' : 'Full Name'}
                    value={authProfile.fullName}
                    onChange={(e) => setAuthProfile({ ...authProfile, fullName: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'אימייל' : 'Email'}
                    </label>
                    <input
                      type="email"
                      value={authProfile.email}
                      onChange={(e) => setAuthProfile({ ...authProfile, email: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'טלפון' : 'Phone'}
                    </label>
                    <input
                      type="tel"
                      value={authProfile.phone}
                      onChange={(e) => setAuthProfile({ ...authProfile, phone: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'כתובת למשלוחים בירושלים (אופציונלי)' : 'Default Jerusalem Delivery Address (Optional)'}
                  </label>
                  <input
                    type="text"
                    placeholder={isHe ? 'רחוב, מספר בית, דירה' : 'Street, building, apt'}
                    value={authProfile.defaultAddress}
                    onChange={(e) => setAuthProfile({ ...authProfile, defaultAddress: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAuthStep('identifier')}
                    className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-600 hover:bg-gray-50"
                  >
                    {isHe ? 'חזור' : 'Back'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 bg-green-600 text-white py-2.5 rounded-xl font-bold hover:bg-green-700 transition text-sm"
                  >
                    {isHe ? 'אמת והתחבר' : 'Verify & Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* PRIMARY MODAL: IN-SITE MENU / CART / ROOM & TABLE RESERVATIONS */}
      {/* ============================================================ */}
      {selectedRest && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[60] backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col relative shadow-2xl">
            <button
              onClick={() => setSelectedRest(null)}
              className="absolute top-4 right-5 text-3xl text-gray-400 hover:text-gray-700 leading-none"
              aria-label="Close"
            >
              &times;
            </button>

            <div className="p-6 text-center border-b">
              <h2 className="text-2xl font-black text-green-700 uppercase tracking-tight">{selectedRest.name}</h2>
              <p className="text-xs text-gray-400 mt-1">
                {selectedRest.location} {selectedRest.chef ? `• ${selectedRest.chef}` : ''}
              </p>
              {(isHe ? selectedRest.hoursHe : selectedRest.hoursEn) && (
                <p className="text-xs text-gray-500 mt-1">
                  {isHe ? selectedRest.hoursHe : selectedRest.hoursEn}
                </p>
              )}
            </div>

            {/* MODAL TABS */}
            <div className="flex border-b bg-gray-50">
              <button
                onClick={() => { setActiveTab('menu'); setFormError(''); }}
                className={`flex-1 py-3.5 font-bold transition text-sm ${activeTab === 'menu' ? 'bg-white text-green-700 border-b-4 border-green-600' : 'text-gray-500 hover:text-gray-700'}`}
              >
                {selectedRest.kind === 'hotel'
                  ? (isHe ? 'חדרים ומחירי ארוחות' : 'Rooms & Meal Pricing')
                  : (isHe ? 'תפריט' : 'Menu')}
              </button>

              {selectedRest.kind === 'hotel' && (
                <button
                  onClick={() => { setActiveTab('booking'); setFormError(''); }}
                  className={`flex-1 py-3.5 font-bold transition text-sm ${activeTab === 'booking' ? 'bg-white text-purple-700 border-b-4 border-purple-600' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {isHe ? 'הזמנת חדר / ארוחות' : 'Reserve Room / Meals'}
                </button>
              )}

              {(selectedRest.serviceMode === 'booking' || selectedRest.serviceMode === 'both') && (
                <button
                  onClick={() => { setActiveTab('booking'); setFormError(''); }}
                  className={`flex-1 py-3.5 font-bold transition text-sm ${activeTab === 'booking' ? 'bg-white text-blue-700 border-b-4 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {isHe ? 'הזמנת שולחן' : 'Book a Table'}
                </button>
              )}

              {(selectedRest.serviceMode === 'delivery' || selectedRest.serviceMode === 'both') && (
                <button
                  onClick={() => { setActiveTab('order'); setFormError(''); }}
                  className={`flex-1 py-3.5 font-bold transition text-sm ${activeTab === 'order' ? 'bg-white text-amber-700 border-b-4 border-amber-500' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {isHe ? `עגלה ומשלוח (${cartCount})` : `Order & Cart (${cartCount})`}
                </button>
              )}
            </div>

            {/* MODAL BODY */}
            <div className="flex-1 overflow-y-auto p-6 bg-white">
              {/* TAB 1: MENU OR ROOMS & MEALS */}
              {activeTab === 'menu' && (
                <div className="space-y-8">
                  {loadingMenu ? (
                    <FunLoader label={isHe ? 'טוען תפריט...' : 'Loading menu...'} />
                  ) : menu.length === 0 ? (
                    <p className="text-center text-gray-400 py-12">
                      {isHe ? 'אין פריטים זמינים כרגע.' : 'No items loaded yet.'}
                    </p>
                  ) : (
                    <>
                      {categories.map(cat => {
                        const catItems = menu.filter(item => item.category === cat);
                        if (catItems.length === 0) return null;
                        const canOrder = selectedRest.serviceMode === 'delivery' || selectedRest.serviceMode === 'both';

                        return (
                          <div key={cat}>
                            <h3 className={`text-lg font-black text-green-900 ${isHe ? 'border-r-4 pr-3' : 'border-l-4 pl-3'} border-green-600 mb-4 uppercase tracking-wider bg-green-50 py-1`}>
                              {isHe ? categoryLabelsHe[cat] : cat}
                            </h3>
                            <div className="space-y-4">
                              {catItems.map(item => (
                                <div key={item._id} className="flex justify-between items-start border-b border-gray-100 pb-3 gap-4">
                                  <div className="max-w-[72%]">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h4 className="font-bold text-gray-900">{isHe ? item.nameHe : item.nameEn}</h4>
                                      {item.tags && item.tags.map(tag => (
                                        <span key={tag} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          {tag}
                                        </span>
                                      ))}
                                    </div>
                                    {(isHe ? item.descriptionHe : item.descriptionEn) && (
                                      <p className="text-xs text-gray-500 italic mt-1">
                                        {isHe ? item.descriptionHe : item.descriptionEn}
                                      </p>
                                    )}
                                    {item.pairing && (
                                      <p className="text-xs text-purple-800 font-medium mt-1">
                                        🍷 {isHe ? `המלצת יין (CP): ${item.pairing}` : `CP: ${item.pairing}`}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex flex-col items-end gap-1.5 whitespace-nowrap">
                                    <div className="text-right">
                                      <span className="font-bold text-green-700">
                                        {item.price > 0 ? `₪${item.price}` : (isHe ? 'כלול' : 'Included')}
                                      </span>
                                      {item.priceUnit && (
                                        <span className="block text-[11px] text-gray-400">
                                          {isHe ? item.priceUnitHe : item.priceUnit}
                                        </span>
                                      )}
                                    </div>

                                    {canOrder && item.price > 0 && (
                                      <button
                                        onClick={() => addToCart(item)}
                                        className="bg-amber-500 text-white text-xs font-bold px-3 py-1 rounded-lg hover:bg-amber-600 transition"
                                      >
                                        {isHe ? '+ הוסף' : '+ Add'}
                                      </button>
                                    )}

                                    {selectedRest.kind === 'hotel' && item.category === 'Rooms & Suites' && (
                                      <button
                                        onClick={() => {
                                          setRoomForm(prev => ({ ...prev, bookingMode: 'room_and_meals', roomId: item._id }));
                                          setActiveTab('booking');
                                        }}
                                        className="bg-purple-600 text-white text-xs font-bold px-3 py-1 rounded-lg hover:bg-purple-700 transition"
                                      >
                                        {isHe ? 'בחר חדר' : 'Select Room'}
                                      </button>
                                    )}

                                    {selectedRest.kind === 'hotel' && item.category === 'Hotel Dining & Meals' && (
                                      <button
                                        onClick={() => {
                                          setRoomForm(prev => ({
                                            ...prev,
                                            bookingMode: 'meals_only',
                                            mealPlan: item.nameEn.includes('Shabbat') ? 'Shabbat Full Board' : item.nameEn.includes('Half') ? 'Half Board' : 'Breakfast Only'
                                          }));
                                          setActiveTab('booking');
                                        }}
                                        className="bg-emerald-600 text-white text-xs font-bold px-3 py-1 rounded-lg hover:bg-emerald-700 transition"
                                      >
                                        {isHe ? 'הזמן ארוחות' : 'Reserve Meals'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {selectedRest.id === 1 && (
                        <div className="bg-gray-50 p-4 rounded-xl text-xs text-gray-500 space-y-2 border border-gray-100">
                          <p className="font-semibold text-gray-700">
                            {isHe
                              ? 'Ve = טבעוני | V = צמחוני | GF = ללא גלוטן | CP = המלצת יין של השף (יקב טנא)'
                              : 'Ve = Vegan | V = Vegetarian | GF = Gluten Free | CP = Chef\'s Wine Pairing Recommendation (Tanya Winery)'}
                          </p>
                          <p>
                            {isHe
                              ? 'אזהרת אלרגנים: מטבח המסעדה אינו סביבה נקייה מאלרגנים ויתכן מגע משני עם אגוזים, גלוטן, סויה, דגים ואלרגנים נפוצים אחרים.'
                              : 'Allergen disclaimer: Our kitchen is not an allergen-free environment and items may be subject to cross-contact with nuts, gluten, soy, fish, or other common allergens.'}
                          </p>
                        </div>
                      )}

                      {selectedRest.id === 2 && (
                        <div className="bg-gray-50 p-4 rounded-xl text-xs text-gray-500 space-y-1 border border-gray-100">
                          <p className="font-semibold text-gray-700">
                            {isHe
                              ? 'האפי האוור: 10% הנחה מדי יום עד 17:00 • כל הסועדים בשולחן חייבים לבחור באותה אפשרות טעימות'
                              : 'Happy Hour: 10% off daily until 17:00 • All guests at the table must choose the same tasting option (E & OE)'}
                          </p>
                        </div>
                      )}

                      {selectedRest.id === 3 && (
                        <div className="bg-gray-50 p-4 rounded-xl text-xs text-gray-500 space-y-1 border border-gray-100">
                          <p className="font-semibold text-gray-700">
                            {isHe
                              ? 'תוספות לפיצה: בייקון טלה +₪26 | בצק ללא גלוטן +₪18 • חלק מהמוצרים עשויים להכיל אגוזים או יוצרו בסביבת אגוזים.'
                              : 'Pizza Add-ons: Lamb bā-kən +₪26 | Gluten-free dough +₪18 • Disclaimer: Some of our products may contain nuts, or may have been produced in an environment with nuts.'}
                          </p>
                        </div>
                      )}

                      {selectedRest.id === 4 && (
                        <div className="bg-gray-50 p-4 rounded-xl text-xs text-gray-500 space-y-1 border border-gray-100">
                          <p className="font-semibold text-gray-700">
                            {isHe
                              ? 'מינימום הזמנה למשלוח בירושלים: ₪70–₪72 | דמי משלוח: ₪10 (עד 60 דקות)'
                              : 'Jerusalem delivery minimum: ₪70–₪72 | Delivery fee: ₪10 (up to 60 mins)'}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 2A: IN-SITE TABLE RESERVATION FORM (RESTAURANTS) */}
              {activeTab === 'booking' && selectedRest.kind === 'restaurant' && (
                <div className="max-w-lg mx-auto">
                  {tableConfirmation ? (
                    <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center space-y-3">
                      <div className="text-4xl">✅</div>
                      <h3 className="text-xl font-black text-green-800">
                        {isHe ? 'הזמנת השולחן אושרה!' : 'Table Reservation Confirmed!'}
                      </h3>
                      <p className="text-xs text-gray-600">
                        {isHe ? 'מספר אישור:' : 'Confirmation Code:'}{' '}
                        <span className="font-mono font-bold text-green-900">{tableConfirmation.confirmationCode}</span>
                      </p>
                      <div className="bg-white rounded-xl p-4 text-sm text-gray-700 space-y-1 border border-green-100">
                        <p className="font-bold text-gray-900">{tableConfirmation.restaurantName}</p>
                        <p>{tableConfirmation.date} • {tableConfirmation.time} ({tableConfirmation.guests} {isHe ? 'סועדים' : 'guests'})</p>
                        <p>{isHe ? 'אזור ישיבה:' : 'Seating:'} {tableConfirmation.seating}</p>
                        <p>{tableConfirmation.guestName} • {tableConfirmation.phone || tableConfirmation.email}</p>
                      </div>
                      <button
                        onClick={() => setTableConfirmation(null)}
                        className="mt-2 bg-green-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs hover:bg-green-800 transition"
                      >
                        {isHe ? 'בצע הזמנה נוספת' : 'Make Another Reservation'}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={submitTableReservation} className="space-y-4">
                      {!customer && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex justify-between items-center text-xs">
                          <span className="text-blue-900">
                            {isHe ? 'מחובר? הפרטים שלך ימולאו אוטומטית.' : 'Have an account? Sign in to auto-fill your info.'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAuthModal(true)}
                            className="font-bold text-blue-700 underline"
                          >
                            {isHe ? 'התחבר' : 'Login'}
                          </button>
                        </div>
                      )}

                      {formError && (
                        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                          {formError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'תאריך *' : 'Date *'}
                          </label>
                          <input
                            type="date"
                            required
                            value={tableForm.date}
                            onChange={(e) => setTableForm({ ...tableForm, date: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'שעה *' : 'Time *'}
                          </label>
                          <select
                            value={tableForm.time}
                            onChange={(e) => setTableForm({ ...tableForm, time: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          >
                            {["12:30", "13:00", "13:30", "14:00", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00"].map(t => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'מספר סועדים *' : 'Number of Guests *'}
                          </label>
                          <select
                            value={tableForm.guests}
                            onChange={(e) => setTableForm({ ...tableForm, guests: Number(e.target.value) })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12].map(n => (
                              <option key={n} value={n}>{n} {isHe ? 'סועדים' : 'Guests'}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'אזור ישיבה' : 'Seating Preference'}
                          </label>
                          <select
                            value={tableForm.seating}
                            onChange={(e) => setTableForm({ ...tableForm, seating: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          >
                            <option value="Indoor">{isHe ? 'פנים המסעדה' : 'Indoor Dining Room'}</option>
                            <option value="Outdoor / Terrace">{isHe ? 'מרפסת / חוץ' : 'Outdoor / Terrace'}</option>
                            <option value="Bar">{isHe ? 'בר' : 'Bar Seating'}</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          {isHe ? 'שם מלא *' : 'Full Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={tableForm.guestName}
                          onChange={(e) => setTableForm({ ...tableForm, guestName: e.target.value })}
                          className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'טלפון נייד *' : 'Mobile Phone *'}
                          </label>
                          <input
                            type="tel"
                            required
                            value={tableForm.phone}
                            onChange={(e) => setTableForm({ ...tableForm, phone: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'אימייל (אופציונלי)' : 'Email (Optional)'}
                          </label>
                          <input
                            type="email"
                            value={tableForm.email}
                            onChange={(e) => setTableForm({ ...tableForm, email: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          {isHe ? 'הערות מיוחדות (אלרגיות, חגיגה וכו׳)' : 'Special Requests (Allergies, Celebration, etc.)'}
                        </label>
                        <input
                          type="text"
                          value={tableForm.notes}
                          onChange={(e) => setTableForm({ ...tableForm, notes: e.target.value })}
                          className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition disabled:opacity-50"
                      >
                        {submitting
                          ? (isHe ? 'שולח הזמנה...' : 'Confirming Reservation...')
                          : (isHe ? 'אשר הזמנת שולחן' : 'Confirm Table Reservation')}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* TAB 2B: IN-SITE HOTEL ROOM & MEALS RESERVATION FORM */}
              {activeTab === 'booking' && selectedRest.kind === 'hotel' && (
                <div className="max-w-lg mx-auto">
                  {roomConfirmation ? (
                    <div className="bg-purple-50 border border-purple-200 rounded-2xl p-6 text-center space-y-3">
                      <div className="text-4xl">🏨</div>
                      <h3 className="text-xl font-black text-purple-900">
                        {isHe ? 'ההזמנה במלון אושרה!' : 'Hotel Reservation Confirmed!'}
                      </h3>
                      <p className="text-xs text-gray-600">
                        {isHe ? 'מספר אישור:' : 'Confirmation Code:'}{' '}
                        <span className="font-mono font-bold text-purple-950">{roomConfirmation.confirmationCode}</span>
                      </p>
                      <div className="bg-white rounded-xl p-4 text-sm text-gray-700 space-y-1 border border-purple-100">
                        <p className="font-bold text-gray-900">{roomConfirmation.hotelName}</p>
                        <p>{isHe ? roomConfirmation.roomNameHe : roomConfirmation.roomName}</p>
                        <p>
                          {roomConfirmation.checkIn}
                          {roomConfirmation.bookingMode !== 'Meals / Shabbat Dining Only' ? ` → ${roomConfirmation.checkOut} (${roomConfirmation.nights} ${isHe ? 'לילות' : 'nights'})` : ''}
                        </p>
                        <p>{isHe ? 'תוכנית ארוחות:' : 'Meal Plan:'} {roomConfirmation.mealPlan}</p>
                        <p className="font-bold text-green-700 pt-1">
                          {isHe ? 'סה״כ משוער:' : 'Estimated Total:'} ₪{roomConfirmation.estimatedTotal}
                        </p>
                      </div>
                      <button
                        onClick={() => setRoomConfirmation(null)}
                        className="mt-2 bg-purple-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs hover:bg-purple-800 transition"
                      >
                        {isHe ? 'בצע הזמנה נוספת' : 'Make Another Reservation'}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={submitRoomReservation} className="space-y-4">
                      {!customer && (
                        <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 flex justify-between items-center text-xs">
                          <span className="text-purple-900">
                            {isHe ? 'התחבר עם אימייל או טלפון למילוי מהיר.' : 'Login with email or phone to auto-fill your details.'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAuthModal(true)}
                            className="font-bold text-purple-700 underline"
                          >
                            {isHe ? 'התחבר' : 'Login'}
                          </button>
                        </div>
                      )}

                      {formError && (
                        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                          {formError}
                        </div>
                      )}

                      {/* MODE TOGGLE: ROOM + MEALS vs MEALS / SHABBAT ONLY */}
                      <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setRoomForm({ ...roomForm, bookingMode: 'room_and_meals', mealPlan: 'Bed & Breakfast' })}
                          className={`py-2 rounded-lg text-xs font-bold transition ${roomForm.bookingMode === 'room_and_meals' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-600'}`}
                        >
                          {isHe ? 'חדר + ארוחות' : 'Room + Meal Plan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRoomForm({ ...roomForm, bookingMode: 'meals_only', mealPlan: 'Shabbat Full Board' })}
                          className={`py-2 rounded-lg text-xs font-bold transition ${roomForm.bookingMode === 'meals_only' ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-600'}`}
                        >
                          {isHe ? 'ארוחות / סעודות שבת בלבד' : 'Meals / Shabbat Dining Only'}
                        </button>
                      </div>

                      {roomForm.bookingMode === 'room_and_meals' && (
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'סוג חדר / חבילה *' : 'Room Type / Package *'}
                          </label>
                          <select
                            value={roomForm.roomId}
                            onChange={(e) => setRoomForm({ ...roomForm, roomId: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                          >
                            {menu.filter(m => m.category === 'Rooms & Suites').map(room => (
                              <option key={room._id} value={room._id}>
                                {isHe ? `${room.nameHe} — ₪${room.price}/לילה` : `${room.nameEn} — ₪${room.price}/night`}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className={`grid grid-cols-1 ${roomForm.bookingMode === 'room_and_meals' ? 'sm:grid-cols-2' : ''} gap-4`}>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {roomForm.bookingMode === 'room_and_meals'
                              ? (isHe ? 'תאריך הגעה *' : 'Check-in Date *')
                              : (isHe ? 'תאריך הארוחות / שבת *' : 'Dining / Shabbat Date *')}
                          </label>
                          <input
                            type="date"
                            required
                            value={roomForm.checkIn}
                            onChange={(e) => setRoomForm({ ...roomForm, checkIn: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                          />
                        </div>
                        {roomForm.bookingMode === 'room_and_meals' && (
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                              {isHe ? 'תאריך עזיבה *' : 'Check-out Date *'}
                            </label>
                            <input
                              type="date"
                              required
                              value={roomForm.checkOut}
                              onChange={(e) => setRoomForm({ ...roomForm, checkOut: e.target.value })}
                              className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'מבוגרים' : 'Adults'}
                          </label>
                          <select
                            value={roomForm.adults}
                            onChange={(e) => setRoomForm({ ...roomForm, adults: Number(e.target.value) })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                          >
                            {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'ילדים' : 'Children'}
                          </label>
                          <select
                            value={roomForm.children}
                            onChange={(e) => setRoomForm({ ...roomForm, children: Number(e.target.value) })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                          >
                            {[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'בסיס אירוח / ארוחות' : 'Meal Plan'}
                          </label>
                          <select
                            value={roomForm.mealPlan}
                            onChange={(e) => setRoomForm({ ...roomForm, mealPlan: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                          >
                            {roomForm.bookingMode === 'room_and_meals' && (
                              <option value="Bed & Breakfast">{isHe ? 'לינה וארוחת בוקר' : 'Bed & Breakfast'}</option>
                            )}
                            {roomForm.bookingMode === 'meals_only' && (
                              <option value="Breakfast Only">{isHe ? 'ארוחת בוקר בלבד' : 'Breakfast Only'}</option>
                            )}
                            <option value="Half Board">{isHe ? 'חצי פנסיון' : 'Half Board'}</option>
                            <option value="Shabbat Full Board">{isHe ? 'פנסיון מלא לשבת' : 'Shabbat Full Board'}</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          {isHe ? 'שם מלא *' : 'Guest Full Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={roomForm.guestName}
                          onChange={(e) => setRoomForm({ ...roomForm, guestName: e.target.value })}
                          className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'טלפון *' : 'Phone *'}
                          </label>
                          <input
                            type="tel"
                            required
                            value={roomForm.phone}
                            onChange={(e) => setRoomForm({ ...roomForm, phone: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'אימייל' : 'Email'}
                          </label>
                          <input
                            type="email"
                            value={roomForm.email}
                            onChange={(e) => setRoomForm({ ...roomForm, email: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          {isHe ? 'בקשות מיוחדות (חדרים צמודים, קומה נמוכה לשבת, לול וכו׳)' : 'Special Requests (Connecting rooms, low floor for Shabbat, crib, etc.)'}
                        </label>
                        <input
                          type="text"
                          value={roomForm.notes}
                          onChange={(e) => setRoomForm({ ...roomForm, notes: e.target.value })}
                          className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-purple-600"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-purple-600 text-white py-3 rounded-xl font-bold hover:bg-purple-700 transition disabled:opacity-50"
                      >
                        {submitting
                          ? (isHe ? 'שולח הזמנה...' : 'Submitting Reservation...')
                          : (isHe ? 'אשר הזמנה במלון' : 'Confirm Hotel Reservation')}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* TAB 3: IN-SITE DELIVERY / PICKUP CART & CHECKOUT */}
              {activeTab === 'order' && (
                <div className="max-w-lg mx-auto space-y-5">
                  {orderConfirmation ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-3">
                      <div className="text-4xl">🛵</div>
                      <h3 className="text-xl font-black text-amber-900">
                        {isHe ? 'ההזמנה נשלחה למסעדה!' : 'Order Sent to Restaurant!'}
                      </h3>
                      <p className="text-xs text-gray-600">
                        {isHe ? 'מספר הזמנה:' : 'Order Code:'}{' '}
                        <span className="font-mono font-bold text-amber-950">{orderConfirmation.confirmationCode}</span>
                      </p>
                      <div className="bg-white rounded-xl p-4 text-sm text-gray-700 space-y-1 border border-amber-100">
                        <p className="font-bold text-gray-900">{orderConfirmation.restaurantName}</p>
                        <p>{isHe ? 'זמן משוער:' : 'Estimated Time:'} {orderConfirmation.etaMinutes}</p>
                        <p>{orderConfirmation.address}</p>
                        <p className="font-bold text-green-700 pt-1">
                          {isHe ? 'סה״כ לתשלום:' : 'Total:'} ₪{orderConfirmation.total}
                        </p>
                      </div>
                      <button
                        onClick={() => { setOrderConfirmation(null); setActiveTab('menu'); }}
                        className="mt-2 bg-amber-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs hover:bg-amber-700 transition"
                      >
                        {isHe ? 'הזמן פריטים נוספים' : 'Order More Items'}
                      </button>
                    </div>
                  ) : cart.length === 0 ? (
                    <div className="text-center py-10 space-y-3">
                      <p className="text-gray-500 font-medium">
                        {isHe ? 'העגלה שלך ריקה כרגע.' : 'Your cart is currently empty.'}
                      </p>
                      <button
                        onClick={() => setActiveTab('menu')}
                        className="bg-green-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs hover:bg-green-700 transition"
                      >
                        {isHe ? 'חזרה לתפריט להוספת מנות' : 'Back to Menu to Add Items'}
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* CART ITEMS */}
                      <div className="bg-gray-50 rounded-2xl p-4 space-y-3 border border-gray-200">
                        <h3 className="font-black text-sm text-gray-800 uppercase">
                          {isHe ? 'הפריטים שבחרת' : 'Your Selected Items'}
                        </h3>
                        {cart.map(item => (
                          <div key={item._id} className="flex justify-between items-center text-sm border-b border-gray-200 pb-2">
                            <div>
                              <p className="font-bold text-gray-900">{isHe ? item.nameHe : item.nameEn}</p>
                              <p className="text-xs text-gray-500">₪{item.price} × {item.qty}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item._id, -1)}
                                className="w-7 h-7 rounded-lg bg-white border border-gray-300 font-bold hover:bg-gray-100"
                              >
                                -
                              </button>
                              <span className="font-bold w-5 text-center">{item.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item._id, 1)}
                                className="w-7 h-7 rounded-lg bg-white border border-gray-300 font-bold hover:bg-gray-100"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                        <div className="text-xs text-gray-600 space-y-1 pt-1">
                          <div className="flex justify-between">
                            <span>{isHe ? 'סכום ביניים:' : 'Subtotal:'}</span>
                            <span>₪{cartSubtotal}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{isHe ? 'דמי משלוח:' : 'Delivery Fee:'}</span>
                            <span>{orderForm.fulfillmentType === 'delivery' ? `₪${selectedRest.deliveryFee || 15}` : '₪0'}</span>
                          </div>
                          <div className="flex justify-between font-black text-sm text-green-800 pt-1 border-t">
                            <span>{isHe ? 'סה״כ:' : 'Total:'}</span>
                            <span>₪{cartSubtotal + (orderForm.fulfillmentType === 'delivery' ? (selectedRest.deliveryFee || 15) : 0)}</span>
                          </div>
                        </div>
                      </div>

                      {/* CHECKOUT FORM */}
                      <form onSubmit={submitFoodOrder} className="space-y-3.5">
                        {formError && (
                          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                            {formError}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setOrderForm({ ...orderForm, fulfillmentType: 'delivery' })}
                            className={`flex-1 py-2 rounded-xl font-bold text-xs border transition ${orderForm.fulfillmentType === 'delivery' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-700 border-gray-300'}`}
                          >
                            {isHe ? 'משלוח עד הבית' : 'Delivery'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrderForm({ ...orderForm, fulfillmentType: 'pickup' })}
                            className={`flex-1 py-2 rounded-xl font-bold text-xs border transition ${orderForm.fulfillmentType === 'pickup' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-700 border-gray-300'}`}
                          >
                            {isHe ? 'איסוף עצמי' : 'Self Pickup'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                              {isHe ? 'שם מלא *' : 'Full Name *'}
                            </label>
                            <input
                              type="text"
                              required
                              value={orderForm.customerName}
                              onChange={(e) => setOrderForm({ ...orderForm, customerName: e.target.value })}
                              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                              {isHe ? 'טלפון *' : 'Phone *'}
                            </label>
                            <input
                              type="tel"
                              required
                              value={orderForm.phone}
                              onChange={(e) => setOrderForm({ ...orderForm, phone: e.target.value })}
                              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                            />
                          </div>
                        </div>

                        {orderForm.fulfillmentType === 'delivery' && (
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                              {isHe ? 'כתובת למשלוח בירושלים *' : 'Jerusalem Delivery Address *'}
                            </label>
                            <input
                              type="text"
                              required
                              placeholder={isHe ? 'רחוב, מספר בית, קומה ודירה' : 'Street, building number, floor & apt'}
                              value={orderForm.address}
                              onChange={(e) => setOrderForm({ ...orderForm, address: e.target.value })}
                              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            {isHe ? 'הערות למטבח / לשליח' : 'Kitchen / Courier Notes'}
                          </label>
                          <input
                            type="text"
                            value={orderForm.notes}
                            onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full bg-green-600 text-white py-3 rounded-xl font-bold hover:bg-green-700 transition disabled:opacity-50"
                        >
                          {submitting
                            ? (isHe ? 'שולח הזמנה...' : 'Placing Order...')
                            : (isHe ? 'שלח הזמנה עכשיו' : 'Place Order Now')}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* FLOATING CART BAR ON MENU TAB */}
            {activeTab === 'menu' && cartCount > 0 && (
              <div className="p-4 bg-amber-50 border-t border-amber-200 flex justify-between items-center">
                <span className="text-sm font-bold text-amber-950">
                  {isHe
                    ? `${cartCount} פריטים בעגלה • סה״כ ₪${cartSubtotal}`
                    : `${cartCount} item(s) in cart • Subtotal ₪${cartSubtotal}`}
                </span>
                <button
                  onClick={() => setActiveTab('order')}
                  className="bg-amber-600 text-white px-5 py-2 rounded-xl font-bold text-xs hover:bg-amber-700 transition"
                >
                  {isHe ? 'המשך לקופה ←' : 'Proceed to Checkout →'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MY BOOKINGS & ORDERS MODAL                                   */}
      {/* ============================================================ */}
      {showActivity && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[70] backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col relative shadow-2xl">
            <button
              onClick={() => setShowActivity(false)}
              className="absolute top-4 right-5 text-3xl text-gray-400 hover:text-gray-700 leading-none"
              aria-label="Close"
            >
              &times;
            </button>
            <div className="p-6 border-b text-center">
              <h2 className="text-xl font-black text-green-700 uppercase">
                {isHe ? 'ההזמנות והשולחנות שלי' : 'My Bookings & Orders'}
              </h2>
              {customer && (
                <p className="text-xs text-gray-500 mt-1">
                  {customer.fullName ? `${customer.fullName} • ` : ''}{customer.email || customer.phone}
                </p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
              {totalActivityCount === 0 ? (
                <p className="text-center text-gray-400 py-10">
                  {isHe ? 'עדיין לא בוצעו הזמנות.' : 'No reservations or orders placed yet.'}
                </p>
              ) : (
                <>
                  {activity.tableReservations.length > 0 && (
                    <div>
                      <h3 className="font-black text-blue-800 uppercase text-xs mb-2">
                        {isHe ? 'הזמנות שולחן' : 'Table Reservations'}
                      </h3>
                      <div className="space-y-2">
                        {activity.tableReservations.map(b => (
                          <div key={b.confirmationCode} className="p-3 rounded-xl bg-blue-50/60 border border-blue-100 flex justify-between items-center">
                            <div>
                              <p className="font-bold text-gray-900">{b.restaurantName} ({b.guests} {isHe ? 'סועדים' : 'guests'})</p>
                              <p className="text-xs text-gray-600">{b.date} • {b.time} • {b.guestName}</p>
                            </div>
                            <span className="font-mono text-xs font-bold text-blue-800">{b.confirmationCode}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activity.roomReservations.length > 0 && (
                    <div>
                      <h3 className="font-black text-purple-800 uppercase text-xs mb-2">
                        {isHe ? 'הזמנות חדרים וארוחות במלונות' : 'Hotel Room & Meal Reservations'}
                      </h3>
                      <div className="space-y-2">
                        {activity.roomReservations.map(r => (
                          <div key={r.confirmationCode} className="p-3 rounded-xl bg-purple-50/60 border border-purple-100 flex justify-between items-center">
                            <div>
                              <p className="font-bold text-gray-900">{r.hotelName} — {isHe ? r.roomNameHe : r.roomName}</p>
                              <p className="text-xs text-gray-600">
                                {r.checkIn}{r.bookingMode !== 'Meals / Shabbat Dining Only' ? ` → ${r.checkOut}` : ''} • {r.mealPlan} • ₪{r.estimatedTotal}
                              </p>
                            </div>
                            <span className="font-mono text-xs font-bold text-purple-900">{r.confirmationCode}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activity.orders.length > 0 && (
                    <div>
                      <h3 className="font-black text-amber-800 uppercase text-xs mb-2">
                        {isHe ? 'הזמנות משלוח ואיסוף' : 'Delivery & Pickup Orders'}
                      </h3>
                      <div className="space-y-2">
                        {activity.orders.map(o => (
                          <div key={o.confirmationCode} className="p-3 rounded-xl bg-amber-50/60 border border-amber-100 flex justify-between items-center">
                            <div>
                              <p className="font-bold text-gray-900">{o.restaurantName} — ₪{o.total}</p>
                              <p className="text-xs text-gray-600">{o.items.length} {isHe ? 'פריטים' : 'items'} • {o.address}</p>
                            </div>
                            <span className="font-mono text-xs font-bold text-amber-900">{o.confirmationCode}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ESTABLISHMENT ONBOARDING / PARTNER INQUIRY MODAL             */}
      {/* ============================================================ */}
      {showPartnerModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[70] backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 relative shadow-2xl space-y-5">
            <button
              onClick={() => setShowPartnerModal(false)}
              className="absolute top-4 right-5 text-3xl text-gray-400 hover:text-gray-700 leading-none"
              aria-label="Close"
            >
              &times;
            </button>

            <div className="text-center">
              <h2 className="text-2xl font-black text-green-700">
                {isHe ? 'הצטרפות לרשת OU Eats Israel' : 'Join Our Growing Network'}
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                {isHe
                  ? 'מלאו את פרטי העסק ונציג מטעמנו יחזור אליכם בהקדם'
                  : 'Fill out your establishment details and our team will reach out shortly'}
              </p>
            </div>

            {partnerConfirmation ? (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-6 text-center space-y-3">
                <div className="text-4xl">🤝</div>
                <h3 className="text-xl font-black text-green-800">
                  {isHe ? 'הפנייה התקבלה בהצלחה!' : 'Inquiry Received!'}
                </h3>
                <p className="text-xs text-gray-600">
                  {isHe ? 'מספר פנייה:' : 'Reference Code:'}{' '}
                  <span className="font-mono font-bold text-green-950">{partnerConfirmation.referenceCode}</span>
                </p>
                <div className="bg-white rounded-xl p-4 text-sm text-gray-700 space-y-1 border border-green-100">
                  <p className="font-bold text-gray-900">
                    {partnerConfirmation.establishmentName} ({partnerConfirmation.establishmentType})
                  </p>
                  <p>{partnerConfirmation.address}, {partnerConfirmation.city}</p>
                  <p>{partnerConfirmation.contactName} • {partnerConfirmation.phone}</p>
                  <p className="text-xs text-gray-500">
                    {isHe ? 'גוף כשרות נוכחי:' : 'Current Certifier:'} {partnerConfirmation.currentCertifier}
                  </p>
                </div>
                <button
                  onClick={() => setShowPartnerModal(false)}
                  className="mt-2 bg-green-700 text-white px-6 py-2.5 rounded-xl font-bold text-xs hover:bg-green-800 transition"
                >
                  {isHe ? 'סגור' : 'Close'}
                </button>
              </div>
            ) : (
              <form onSubmit={submitPartnerInquiry} className="space-y-3.5">
                {partnerError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
                    {partnerError}
                  </div>
                )}

                {/* Restaurant or Hotel Toggle */}
                <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPartnerForm({ ...partnerForm, establishmentType: 'Restaurant' })}
                    className={`py-2 rounded-lg text-xs font-bold transition ${partnerForm.establishmentType === 'Restaurant' ? 'bg-white text-green-700 shadow-sm' : 'text-gray-600'}`}
                  >
                    {isHe ? 'מסעדה' : 'Restaurant'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartnerForm({ ...partnerForm, establishmentType: 'Hotel' })}
                    className={`py-2 rounded-lg text-xs font-bold transition ${partnerForm.establishmentType === 'Hotel' ? 'bg-white text-green-700 shadow-sm' : 'text-gray-600'}`}
                  >
                    {isHe ? 'מלון' : 'Hotel'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'שם המסעדה או המלון *' : 'Restaurant or Hotel Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerForm.establishmentName}
                    onChange={(e) => setPartnerForm({ ...partnerForm, establishmentName: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'שם איש קשר *' : 'Contact Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerForm.contactName}
                    onChange={(e) => setPartnerForm({ ...partnerForm, contactName: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'מספר טלפון *' : 'Phone Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={partnerForm.phone}
                      onChange={(e) => setPartnerForm({ ...partnerForm, phone: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'כתובת אימייל *' : 'Email *'}
                    </label>
                    <input
                      type="email"
                      required
                      value={partnerForm.email}
                      onChange={(e) => setPartnerForm({ ...partnerForm, email: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'כתובת *' : 'Address *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={partnerForm.address}
                      onChange={(e) => setPartnerForm({ ...partnerForm, address: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {isHe ? 'עיר *' : 'City *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={partnerForm.city}
                      onChange={(e) => setPartnerForm({ ...partnerForm, city: e.target.value })}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isHe ? 'גוף כשרות נוכחי *' : 'Current Certifier *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isHe ? 'לדוגמה: OU, רבנות ירושלים, בד״ץ וכו׳' : 'e.g., OU, Rabbanut, Badatz, etc.'}
                    value={partnerForm.currentCertifier}
                    onChange={(e) => setPartnerForm({ ...partnerForm, currentCertifier: e.target.value })}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-green-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-green-600 text-white py-3 rounded-xl font-bold hover:bg-green-700 transition disabled:opacity-50"
                >
                  {submitting
                    ? (isHe ? 'שולח פרטים...' : 'Submitting...')
                    : (isHe ? 'שלח פנייה להצטרפות' : 'Submit Application')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
