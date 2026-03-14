import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, BarChart3, Bell, BookOpen, Briefcase, Building2, CalendarDays, Camera, ChevronDown, FileText, GripVertical, KeyRound, LayoutDashboard, ListOrdered, LogOut, Menu, MessageSquare, Moon, MoreVertical, Pencil, PlayCircle, PlusCircle, Search, ShoppingCart, Star, Sun, Trash2, UserCircle2, UserCog, UserPlus, Users, WalletCards, Youtube } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import api, { setApiToken } from './lib/api';
import { academicYearsByLevel, educationLevels, languages, paymentMethods, statuses, weekdays } from './lib/constants';
import AdminReportsSection from './components/AdminReportsSection';

const nav = {
    admin: [['dashboard', 'الرئيسية', LayoutDashboard], ['students', 'الطلاب', Users], ['teachers', 'الأساتذة', UserCog], ['classrooms', 'القاعات', Building2], ['classes', 'الأقسام', Briefcase], ['reports', 'التقارير', BarChart3]],
    teacher: [['dashboard', 'الرئيسية', LayoutDashboard], ['classes', 'الأقسام', Briefcase], ['lessons', 'الدروس', BookOpen]],
    student: [['dashboard', 'الرئيسية', LayoutDashboard], ['classes', 'الأقسام', Briefcase], ['lessons', 'الدروس', MessageSquare]],
};

const roleLabelsAr = {
    admin: 'مدير',
    teacher: 'أستاذ',
    student: 'طالب',
};

const colors = ['#ff6b35', '#0f766e', '#1d4ed8', '#ca8a04'];

export default function AcademyApp() {
    const [token, setToken] = useState(() => localStorage.getItem('academy_token') || '');
    const [locale, setLocale] = useState(() => localStorage.getItem('academy_locale') || 'ar');
    const [user, setUser] = useState(null);
    const [dash, setDash] = useState(null);
    const [data, setData] = useState({
        students: [],
        studentsMeta: null,
        teachers: [],
        teachersMeta: null,
        classrooms: [],
        classroomsMeta: null,
        classes: [],
        reports: [],
        reportsMeta: null,
        reportsAnalytics: null,
    });
    const [tablePaging, setTablePaging] = useState({
        students: { page: 1, perPage: '10' },
        teachers: { page: 1, perPage: '10' },
        classrooms: { page: 1, perPage: '10' },
    });
    const [page, setPage] = useState('dashboard');
    const [q, setQ] = useState('');
    const [selected, setSelected] = useState(null);
    const [modal, setModal] = useState(null);
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [auth, setAuth] = useState({ email: '', password: '' });
    const [collapsed, setCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const [globalError, setGlobalError] = useState('');
    const [createdAccount, setCreatedAccount] = useState(null);
    const [passwordModalOpen, setPasswordModalOpen] = useState(false);
    const [darkMode, setDarkMode] = useState(() => localStorage.getItem('academy_theme') === 'dark');
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [notificationTarget, setNotificationTarget] = useState(null);
    const [avatarBusy, setAvatarBusy] = useState(false);
    const [showLoginForm, setShowLoginForm] = useState(false);
    const [landingMenuOpen, setLandingMenuOpen] = useState(false);
    const profileMenuRef = useRef(null);
    const avatarInputRef = useRef(null);

    useEffect(() => localStorage.setItem('academy_locale', locale), [locale]);
    useEffect(() => localStorage.setItem('academy_theme', darkMode ? 'dark' : 'light'), [darkMode]);

    useEffect(() => {
        setApiToken(token);
        if (!token) {
            setLoading(false);
            setUser(null);
            return;
        }
        boot();
    }, [token]);

    useEffect(() => {
        function updateScreenMode() {
            const mobile = window.innerWidth <= 1000;
            setIsMobile(mobile);
            if (!mobile) {
                setMobileSidebarOpen(false);
            }
        }

        updateScreenMode();
        window.addEventListener('resize', updateScreenMode);
        return () => window.removeEventListener('resize', updateScreenMode);
    }, []);

    useEffect(() => {
        function closeOnOutsideClick(event) {
            if (!profileMenuRef.current?.contains(event.target)) {
                setProfileMenuOpen(false);
            }
        }
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, []);

    useEffect(() => {
        const targets = document.querySelectorAll('.reveal-on-scroll');
        if (!targets.length) return;
        document.body.classList.add('reveal-ready');

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.16 });

        targets.forEach((item) => observer.observe(item));
        return () => {
            observer.disconnect();
            document.body.classList.remove('reveal-ready');
        };
    }, [user]);

    useEffect(() => {
        if (showLoginForm) setLandingMenuOpen(false);
    }, [showLoginForm]);

    async function boot() {
        setLoading(true);
        try {
            const [{ data: me }, { data: db }] = await Promise.all([api.get('/me'), api.get('/dashboard')]);
            setUser(me);
            setDash(db);
            await load(me.role);
        } catch {
            logout();
        } finally {
            setLoading(false);
        }
    }

    async function load(role = user?.role) {
        const classes = (await api.get('/classes')).data;
        const next = {
            students: [],
            studentsMeta: null,
            teachers: [],
            teachersMeta: null,
            classrooms: [],
            classroomsMeta: null,
            classes,
            reports: [],
            reportsMeta: null,
            reportsAnalytics: null,
        };
        if (role === 'admin') {
            const [students, teachers, classrooms, reports, analytics] = await Promise.all([
                api.get('/students', { params: buildTableParams(tablePaging.students) }),
                api.get('/teachers', { params: buildTableParams(tablePaging.teachers) }),
                api.get('/classrooms', { params: buildTableParams(tablePaging.classrooms) }),
                api.get('/reports/students'),
                api.get('/reports/analytics'),
            ]);
            next.students = students.data?.data || [];
            next.studentsMeta = students.data?.meta || null;
            next.teachers = teachers.data?.data || [];
            next.teachersMeta = teachers.data?.meta || null;
            next.classrooms = classrooms.data?.data || [];
            next.classroomsMeta = classrooms.data?.meta || null;
            next.reports = reports.data?.data || [];
            next.reportsMeta = reports.data?.meta || null;
            next.reportsAnalytics = analytics.data || null;
        }
        setData(next);
    }

    function buildTableParams(paging) {
        if (!paging) return {};
        if (paging.perPage === 'all') return { all: 1 };
        return { page: Number(paging.page || 1), per_page: Number(paging.perPage || 10) };
    }

    async function fetchTableResource(resource, nextPage, nextPerPage) {
        const params = buildTableParams({ page: nextPage, perPage: nextPerPage });
        const { data: response } = await api.get(`/${resource}`, { params });
        const rows = Array.isArray(response) ? response : (response?.data || []);
        const meta = response?.meta || null;
        setData((current) => ({ ...current, [`${resource}`]: rows, [`${resource}Meta`]: meta }));
        setTablePaging((current) => ({
            ...current,
            [resource]: {
                page: meta?.current_page || nextPage || 1,
                perPage: nextPerPage,
            },
        }));
    }

    async function refresh() {
        const { data: db } = await api.get('/dashboard');
        setDash(db);
        await load();
    }

    async function login(event) {
        event.preventDefault();
        setBusy(true);
        setGlobalError('');
        try {
            const { data } = await api.post('/login', auth);
            localStorage.setItem('academy_token', data.token);
            setToken(data.token);
        } catch (error) {
            setGlobalError(error?.response?.data?.message || 'فشل تسجيل الدخول. تأكد من البيانات.');
        } finally {
            setBusy(false);
        }
    }

    async function uploadAvatar(event) {
        const file = event.target.files?.[0] || null;
        event.target.value = '';
        if (!file) return;

        setAvatarBusy(true);
        setGlobalError('');
        try {
            const payload = new FormData();
            payload.append('avatar', file);
            const { data: response } = await api.post('/profile/avatar', payload, { headers: { Accept: 'application/json' } });
            if (response?.user) setUser(response.user);
            setProfileMenuOpen(false);
        } catch (error) {
            if (error?.response?.status === 422) {
                const serverErrors = error?.response?.data?.errors || {};
                const firstError = Object.values(serverErrors)?.[0]?.[0];
                const serverMessage = error?.response?.data?.message;
                setGlobalError(firstError || serverMessage || 'ملف الصورة غير صالح.');
            } else {
                setGlobalError('فشل رفع الصورة. حاول مرة أخرى.');
            }
        } finally {
            setAvatarBusy(false);
        }
    }

    async function logout() {
        try {
            if (token) await api.post('/logout');
        } catch {}
        localStorage.removeItem('academy_token');
        setToken('');
        setUser(null);
    }

    async function openClass(id) {
        const response = await api.get(`/classes/${id}`);
        setSelected(response.data);
        return response.data;
    }

    async function toggleClass(id) {
        if (selected?.id === id) {
            setSelected(null);
            return;
        }
        await openClass(id);
    }

    function navigateBySidebar(nextPage) {
        setPage(nextPage);
        setSelected(null);
        setNotificationTarget(null);
    }

    async function openFromNotification(notification) {
        if (!notification?.class_id) return;
        await openClass(notification.class_id);
        setNotificationTarget(notification);
        setPage('lessons');
    }

    useEffect(() => {
        if (!user?.role) return;
        setPage('dashboard');
        setSelected(null);
        setNotificationTarget(null);
    }, [user?.id, user?.role]);

    async function save(resource, payload, id) {
        setBusy(true);
        setGlobalError('');
        try {
            let response = null;
            if (id) await api.put(`/${resource}/${id}`, payload);
            else response = await api.post(`/${resource}`, payload);

            const credentials = response?.data?.credentials;
            if (credentials && (resource === 'students' || resource === 'teachers')) {
                setCreatedAccount({
                    type: resource === 'students' ? 'طالب' : 'أستاذ',
                    email: credentials.email,
                    password: credentials.password,
                });
            }
            setModal(null);
            await refresh();
        } catch (error) {
            if (error?.response?.status === 422) {
                const serverErrors = error?.response?.data?.errors || {};
                const firstError = Object.values(serverErrors)?.[0]?.[0];
                setGlobalError(firstError || 'تحقق من صحة البيانات المدخلة.');
            } else {
                setGlobalError('فشل الحفظ. حاول مرة أخرى.');
            }
        } finally {
            setBusy(false);
        }
    }

    async function remove(resource, id) {
        await api.delete(`/${resource}/${id}`);
        await refresh();
    }

    async function action(url, payload) {
        setBusy(true);
        setGlobalError('');
        try {
            const response = await api.post(url, payload);
            const credentials = response?.data?.credentials;
            if (credentials) {
                const isTeacher = String(url).includes('/teachers/');
                setCreatedAccount({
                    type: isTeacher ? 'أستاذ' : 'طالب',
                    email: credentials.email,
                    password: credentials.password,
                });
            }
            await refresh();
            if (selected) await openClass(selected.id);
            return response?.data;
        } catch (error) {
            if (error?.response?.status === 422) {
                const serverErrors = error?.response?.data?.errors || {};
                const firstError = Object.values(serverErrors)?.[0]?.[0];
                const serverMessage = error?.response?.data?.message;
                setGlobalError(firstError || serverMessage || 'تحقق من صحة البيانات المدخلة.');
            } else {
                setGlobalError('فشل تنفيذ الطلب. حاول مرة أخرى.');
            }
            return false;
        } finally {
            setBusy(false);
        }
    }

    const filtered = useMemo(() => {
        const hit = (value) => String(value || '').toLowerCase().includes(q.toLowerCase());
        if (!q) return data;
        return {
            ...data,
            students: data.students.filter((x) => hit(`${x.first_name} ${x.last_name}`)),
            teachers: data.teachers.filter((x) => hit(`${x.first_name} ${x.last_name}`)),
            classrooms: data.classrooms.filter((x) => hit(x.name)),
            classes: data.classes.filter((x) => hit(x.subject)),
            reports: data.reports.filter((x) => hit(x.student_name)),
        };
    }, [data, q]);

    if (loading) return <div className="screen-center">جاري تحميل المنصة...</div>;

    if (!user) {
        return (
            <div className={`guest-stage ${showLoginForm ? 'show-login' : 'show-landing'}`} dir="rtl">
                <section className="guest-view landing-view">
                    <div className="landing-page">
                        <header className="landing-nav">
                            <div className="landing-logo">AB6 أكاديمي</div>
                            <button
                                aria-label={landingMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
                                aria-expanded={landingMenuOpen}
                                className="landing-menu-toggle"
                                onClick={() => setLandingMenuOpen((current) => !current)}
                                type="button"
                            >
                                <Menu size={18} />
                            </button>
                            <div className={`landing-nav-panel ${landingMenuOpen ? 'is-open' : ''}`}>
                                <nav>
                                    <a href="#home" onClick={() => setLandingMenuOpen(false)}>الرئيسية</a>
                                    <a href="#about-us" onClick={() => setLandingMenuOpen(false)}>من نحن</a>
                                    <a href="#contact" onClick={() => setLandingMenuOpen(false)}>الاتصال بنا</a>
                                </nav>
                                <button className="landing-register-btn" onClick={() => { setLandingMenuOpen(false); setShowLoginForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} type="button">
                                    التسجيل
                                    <ArrowLeft size={16} />
                                </button>
                            </div>
                        </header>

                        <section className="landing-hero reveal-on-scroll" id="home">
                            <div className="landing-hero-overlay" />
                            <div className="landing-hero-content">
                                <p className="landing-eyebrow">طريقك نحو النجاح</p>
                                <h1>ابدأ البكالوريا بثقة وتنظيم</h1>
                                <p>
                                    منصة تعليمية مصممة للطالب الجزائري: دروس مرتبة، تمارين مركزة، وتتبع تقدّم واضح يساعدك تحقق هدفك.
                                </p>
                                <div className="landing-hero-actions">
                                    <button className="landing-cta-primary" onClick={() => { setShowLoginForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} type="button">
                                        ارفع التحدي الآن
                                    </button>
                                    <a className="landing-cta-ghost" href="#features">اكتشف المنصة</a>
                                </div>
                            </div>
                        </section>

                        <section className="landing-features reveal-on-scroll" id="features">
                            <div className="landing-section-head">
                                <h2>علاش AB6 هي الحل ليك؟</h2>
                                <p>منهج واضح، أدوات عملية، ومحتوى حديث يخليك تراجع بذكاء وتربح الوقت.</p>
                            </div>
                            <div className="landing-feature-grid">
                                <article className="landing-feature-card">
                                    <div className="landing-feature-icon"><BookOpen size={18} /></div>
                                    <h3>محتوى مرتب</h3>
                                    <p>كل المواد منظمة خطوة بخطوة باش تركز على المهم بدون تضييع.</p>
                                </article>
                                <article className="landing-feature-card">
                                    <div className="landing-feature-icon"><Users size={18} /></div>
                                    <h3>أساتذة أكفاء</h3>
                                    <p>دعم مباشر وتمارين محلولة بطريقة واضحة وسهلة الفهم.</p>
                                </article>
                                <article className="landing-feature-card">
                                    <div className="landing-feature-icon"><PlayCircle size={18} /></div>
                                    <h3>تتبع التقدّم</h3>
                                    <p>شوف نتائجك وتقدّمك في كل مادة باش تعرف وين تزيد تركّز.</p>
                                </article>
                                <article className="landing-feature-card">
                                    <div className="landing-feature-icon"><Star size={18} /></div>
                                    <h3>تحفيز يومي</h3>
                                    <p>خطة مراجعة ومهام صغيرة تحافظ على الاستمرارية حتى للامتحان.</p>
                                </article>
                            </div>
                        </section>

                        <section className="landing-steps reveal-on-scroll" id="about-us">
                            <div className="landing-section-head">
                                <h2>خطوة بخطوة معك في رحلة البكالوريا</h2>
                            </div>
                            <div className="landing-steps-row">
                                <article><span>1</span><h4>أنشئ حسابك</h4><p>سجل بسهولة وابدأ مباشرة.</p></article>
                                <article><span>2</span><h4>اختر المواد</h4><p>ركّز على الأولويات تاعك.</p></article>
                                <article><span>3</span><h4>تابع تقدّمك</h4><p>حل تمارين، وراجع نقاطك.</p></article>
                            </div>
                        </section>

                        <section className="about-us-section reveal-on-scroll">
                            <div className="about-us-block">
                                <div className="about-us-copy">
                                    <h2>نجاحك في البكالوريا ليس صدفة</h2>
                                    <p>
                                        نجاحك نتيجة عمل فريق متكامل. نرافقك يوميا بأساتذة متمكنين يشرحون الأفكار
                                        ببساطة ويخلّيو التحضير أكثر وضوحا وثقة حتى توصل لهدفك.
                                    </p>
                                </div>
                                <div className="about-us-media">
                                    <img alt="AB6 studio team" src="https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200&q=80" />
                                </div>
                            </div>

                            <div className="about-us-block reverse">
                                <div className="about-us-copy">
                                    <h2>لنصنع مستقبل التعليم</h2>
                                    <p>
                                        هدفنا ليس تقديم دروس فقط، بل بناء تجربة تعليمية مرنة تجمع بين التكنولوجيا
                                        والمتابعة المستمرة وتخدم واقع التلميذ الجزائري بطريقة حديثة.
                                    </p>
                                </div>
                                <div className="about-us-media">
                                    <img alt="Student learning with tablet" src="https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1200&q=80" />
                                </div>
                            </div>
                        </section>

                        <footer className="landing-footer" id="contact">
                            <p>جميع الحقوق محفوظة © 2026 AB6 Academy</p>
                        </footer>
                    </div>
                </section>

                <section className="guest-view login-view">
                    <div className="split-login-fullpage">
                        <button className="login-back-button" onClick={() => setShowLoginForm(false)} type="button">العودة للرئيسية</button>
                        <div className="landing-login-panel split-login-panel split-login-full no-visual">
                            <div className="split-login-form">
                                {globalError && <div className="error-banner">{globalError}</div>}
                                <div className="neo-login-card">
                                    <p className="neo-login-title">تسجيل الدخول</p>
                                    <form className="neo-login-form" onSubmit={login}>
                                        <div className="neo-input-group">
                                            <label htmlFor="login-email">البريد الإلكتروني</label>
                                            <input id="login-email" placeholder="أدخل البريد الإلكتروني" value={auth.email} onChange={(event) => setAuth({ ...auth, email: event.target.value })} />
                                        </div>
                                        <div className="neo-input-group">
                                            <label htmlFor="login-password">كلمة المرور</label>
                                            <input id="login-password" placeholder="أدخل كلمة المرور" type="password" value={auth.password} onChange={(event) => setAuth({ ...auth, password: event.target.value })} />
                                            <div className="neo-login-forgot">
                                                <button type="button">نسيت كلمة المرور؟</button>
                                            </div>
                                        </div>
                                        <button className="neo-login-sign" disabled={busy} type="submit">{busy ? 'جاري الدخول...' : 'تسجيل الدخول'}</button>
                                    </form>
                                    <p className="neo-login-signup">
                                        ليس لديك حساب؟
                                        <button className="neo-signup-link" type="button">إنشاء حساب</button>
                                    </p>
                                    <div className="split-login-help">
                                        <button type="button">إعادة تعيين كلمة المرور</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className={`app-shell ${locale === 'ar' ? 'rtl' : ''} ${collapsed ? 'collapsed' : ''} ${mobileSidebarOpen ? 'mobile-open' : ''} ${darkMode ? 'dark-mode' : ''}`}>
            <aside className="sidebar">
                <div className="sidebar-brand"><span className="badge">AB6-TECh</span><h2>Academy OS</h2><p>طريقك نحو النجاح</p></div>
                <nav className="nav-list">
                    {nav[user.role].map(([key, label, Icon]) => (
                        <button className={`nav-item ${page === key ? 'active' : ''}`} key={key} onClick={() => { navigateBySidebar(key); if (isMobile) setMobileSidebarOpen(false); }} type="button"><Icon size={18} /><span>{label}</span></button>
                    ))}
                </nav>
                <div className="sidebar-footer">
                    <button className="nav-item nav-item-logout" onClick={() => { logout(); if (isMobile) setMobileSidebarOpen(false); }} type="button"><LogOut size={18} /><span>تسجيل الخروج</span></button>
                </div>
            </aside>

            <main className="content-shell">
                <header className="topbar">
                    <div className="topbar-left">
                        <button className="menu-button" onClick={() => { if (isMobile) setMobileSidebarOpen((current) => !current); else setCollapsed((current) => !current); }} type="button"><Menu size={18} /></button>
                        <label className="search-box"><Search size={16} /><input placeholder="بحث" value={q} onChange={(event) => setQ(event.target.value)} /></label>
                    </div>
                    <div className="topbar-actions">
                        <select className="pill-select" value={locale} onChange={(event) => setLocale(event.target.value)}>{languages.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
                        <button className="icon-button" onClick={() => setDarkMode((current) => !current)} title={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'} type="button">
                            {darkMode ? <Sun size={17} /> : <Moon size={17} />}
                        </button>
                        <button className="icon-button" type="button"><Bell size={17} /><span className="dot">3</span></button>
                        <div className="profile-dropdown" ref={profileMenuRef}>
                            <button className="user-chip user-trigger" onClick={() => setProfileMenuOpen((current) => !current)} type="button">
                                {user.avatar_path ? <img alt={user.name} className="profile-avatar" src={user.avatar_path} /> : <UserCircle2 size={28} />}
                                <div><span>{user.name}</span><small>{roleLabelsAr[user.role] || user.role}</small></div>
                                <ChevronDown size={16} />
                            </button>
                            {profileMenuOpen && (
                                <div className="profile-menu">
                                    <div className="profile-menu-user">
                                        <strong>{user.name}</strong>
                                        <small>{roleLabelsAr[user.role] || user.role}</small>
                                    </div>
                                    <button className="profile-menu-item" disabled={avatarBusy} onClick={() => avatarInputRef.current?.click()} type="button"><Camera size={15} />{avatarBusy ? 'جاري الرفع...' : 'تغيير الصورة'}</button>
                                    <button className="profile-menu-item" onClick={() => { setProfileMenuOpen(false); setPasswordModalOpen(true); }} type="button"><KeyRound size={15} />تغيير كلمة المرور</button>
                                    <button className="profile-menu-item logout" onClick={() => { setProfileMenuOpen(false); logout(); }} type="button"><LogOut size={15} />تسجيل الخروج</button>
                                </div>
                            )}
                            <input accept="image/*" className="hidden-input" onChange={uploadAvatar} ref={avatarInputRef} type="file" />
                        </div>
                    </div>
                </header>

                <section className="page-content">
                    {globalError && <div className="error-banner">{globalError}</div>}
                    {user.role === 'admin' && <AdminView allStudents={data.students} tablePaging={tablePaging} onPaginate={fetchTableResource} user={user} onError={setGlobalError} page={page} dash={dash} data={filtered} onAct={action} onClass={toggleClass} onDel={remove} onEdit={setModal} selected={selected} onRefreshClass={openClass} />}
                    {user.role !== 'admin' && <RoleView dash={dash} notificationTarget={notificationTarget} onClearNotificationTarget={() => setNotificationTarget(null)} page={page} selected={selected} teacher={user.role === 'teacher'} user={user} classes={filtered.classes} onAct={action} onClass={toggleClass} onOpenNotification={openFromNotification} onRefreshClass={openClass} />}
                </section>
            </main>

            {modal && <EntityModal busy={busy} classrooms={data.classrooms} entity={modal} teachers={data.teachers} onClose={() => setModal(null)} onSave={save} />}
            {createdAccount && <AccountCredentialsModal account={createdAccount} onClose={() => setCreatedAccount(null)} />}
            {passwordModalOpen && <PasswordModal onClose={() => setPasswordModalOpen(false)} onError={setGlobalError} />}
            {isMobile && mobileSidebarOpen && <button className="mobile-overlay" aria-label="Close menu" onClick={() => setMobileSidebarOpen(false)} type="button" />}
        </div>
    );
}

function AdminView({ allStudents, tablePaging, onPaginate, user, onError = () => {}, page, dash, data, onAct, onClass, onDel, onEdit, selected, onRefreshClass }) {
    const [enrollClass, setEnrollClass] = useState(null);
    const [attendanceClass, setAttendanceClass] = useState(null);
    const [pricingEnrollment, setPricingEnrollment] = useState(null);
    const [teacherFinancials, setTeacherFinancials] = useState(null);
    const [classFiltersOpen, setClassFiltersOpen] = useState(false);
    const [studentFiltersOpen, setStudentFiltersOpen] = useState(false);
    const [teacherFiltersOpen, setTeacherFiltersOpen] = useState(false);
    const [studentFilters, setStudentFilters] = useState({ education_level: 'all', academic_year: 'all', first_name: '', last_name: '', birth_date: '' });
    const [teacherFilters, setTeacherFilters] = useState({ education_level: 'all', subject: '', name: '', birth_date: '' });
    const [classFilters, setClassFilters] = useState({
        education_level: 'all',
        academic_year: 'all',
        teacher_id: 'all',
        classroom_id: 'all',
        day: 'all',
        time: '',
    });

    const filteredClasses = useMemo(() => {
        return data.classes.filter((item) => {
            if (classFilters.education_level !== 'all' && item.education_level !== classFilters.education_level) return false;
            if (classFilters.academic_year !== 'all' && item.academic_year !== classFilters.academic_year) return false;
            if (classFilters.teacher_id !== 'all' && Number(item.teacher_id) !== Number(classFilters.teacher_id)) return false;
            if (classFilters.classroom_id !== 'all' && Number(item.classroom_id) !== Number(classFilters.classroom_id)) return false;
            if (classFilters.day !== 'all' && item.day !== classFilters.day) return false;
            if (classFilters.time && !String(item.time || '').startsWith(classFilters.time)) return false;
            return true;
        });
    }, [data.classes, classFilters]);

    const classYears = classFilters.education_level === 'all' ? [] : (academicYearsByLevel[classFilters.education_level] || []);
    const studentYears = studentFilters.education_level === 'all' ? [] : (academicYearsByLevel[studentFilters.education_level] || []);
    const filteredStudents = useMemo(() => {
        return data.students.filter((item) => {
            if (studentFilters.education_level !== 'all' && item.education_level !== studentFilters.education_level) return false;
            if (studentFilters.academic_year !== 'all' && String(item.academic_year) !== String(studentFilters.academic_year)) return false;
            if (studentFilters.first_name && !String(item.first_name || '').toLowerCase().includes(studentFilters.first_name.toLowerCase())) return false;
            if (studentFilters.last_name && !String(item.last_name || '').toLowerCase().includes(studentFilters.last_name.toLowerCase())) return false;
            if (studentFilters.birth_date && String(item.birth_date || '').slice(0, 10) !== studentFilters.birth_date) return false;
            return true;
        });
    }, [data.students, studentFilters]);
    const filteredTeachers = useMemo(() => {
        return data.teachers.filter((item) => {
            if (teacherFilters.education_level !== 'all' && item.education_level !== teacherFilters.education_level) return false;
            if (teacherFilters.subject && !String(item.subject || item.course || '').toLowerCase().includes(teacherFilters.subject.toLowerCase())) return false;
            if (teacherFilters.name && !(`${item.first_name || ''} ${item.last_name || ''}`.toLowerCase().includes(teacherFilters.name.toLowerCase()))) return false;
            if (teacherFilters.birth_date && String(item.birth_date || '').slice(0, 10) !== teacherFilters.birth_date) return false;
            return true;
        });
    }, [data.teachers, teacherFilters]);
    const teacherOptions = useMemo(() => {
        const map = new Map();
        data.classes.forEach((item) => {
            if (item.teacher?.id) map.set(item.teacher.id, item.teacher);
        });
        return [...map.values()];
    }, [data.classes]);
    const classroomOptions = useMemo(() => {
        const map = new Map();
        data.classes.forEach((item) => {
            if (item.classroom?.id) map.set(item.classroom.id, item.classroom);
        });
        return [...map.values()];
    }, [data.classes]);

    useEffect(() => {
        if (page !== 'teachers' && teacherFinancials) setTeacherFinancials(null);
    }, [page, teacherFinancials]);

    async function refreshAttendanceClass() {
        if (!attendanceClass?.id) return null;
        const updated = await onRefreshClass?.(attendanceClass.id);
        if (updated) setAttendanceClass(updated);
        return updated;
    }

    async function openTeacherFinancials(teacher) {
        setTeacherFinancials({
            teacher: { id: teacher.id, name: `${teacher.first_name} ${teacher.last_name}`, education_level: teacher.education_level },
            summary: { classes: 0, due: 0, paid: 0, remaining: 0 },
            classes: [],
            _loading: true,
            _error: '',
        });

        try {
            onError('');
            const res = await api.get(`/teachers/${teacher.id}/financials`);
            setTeacherFinancials({ ...res.data, _loading: false, _error: '' });
        } catch (error) {
            const message = error?.response?.data?.message || 'فشل تحميل تفاصيل الأستاذ.';
            onError(message);
            setTeacherFinancials((current) => ({ ...(current || {}), _loading: false, _error: message }));
        }
    }

    if (page === 'dashboard') {
        const todayWeekday = getTodayWeekdayKey();
        const reportSummary = data.reportsAnalytics?.summary || {};
        const reportTeachers = data.reportsAnalytics?.teachers || [];
        const teacherPaidTotal = reportTeachers.reduce((sum, row) => sum + Number(row.teacher_paid || 0), 0);
        const teacherRemainingTotal = reportTeachers.reduce((sum, row) => sum + Number(row.teacher_remaining || 0), 0);
        const adminTodayClasses = (data.classes || [])
            .filter((item) => item.day === todayWeekday)
            .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));

        return (
            <>
                <section className="hero-card welcome-shell">
                    <div className="welcome-banner">
                        <div className="welcome-copy">
                            <h1>مرحبا بعودتك، {String(user?.name || 'المشرف').split(' ')[0]}</h1>
                            <p>إدارة الطلاب والأساتذة والأقسام والقاعات والمدفوعات والحضور في مكان واحد.</p>
                            <TimeCloudCard />
                        </div>
                        <div className="welcome-media"><img alt="Circuit board" src="https://images.unsplash.com/photo-1518773553398-650c184e0bb3?auto=format&fit=crop&w=900&q=80" /></div>
                    </div>
                </section>
                <Stats items={[
                    { label: 'الطلاب', value: Number(reportSummary.students || 0), trend: 'الإجمالي', trendNote: 'طلاب مسجلون', positive: true, icon: Users, tone: 'tone-money' },
                    { label: 'الأساتذة', value: Number(reportSummary.teachers || reportTeachers.length || 0), trend: 'الإجمالي', trendNote: 'أساتذة نشطون', positive: true, icon: UserCog, tone: 'tone-users' },
                    { label: 'مدفوعات الطلاب', value: eur(reportSummary.paid_fees || 0), trend: 'مدفوع', trendNote: 'رسوم الطلاب', positive: true, icon: WalletCards, tone: 'tone-clients' },
                    { label: 'المتبقي على الطلاب', value: eur(reportSummary.remaining_fees || 0), trend: 'متبقي', trendNote: 'رسوم الطلاب', positive: false, icon: UserPlus, tone: 'tone-sales' },
                    { label: 'مدفوعات الأساتذة', value: eur(teacherPaidTotal || 0), trend: 'مدفوع', trendNote: 'مستحقات الأساتذة', positive: true, icon: ShoppingCart, tone: 'tone-money' },
                    { label: 'المتبقي للأساتذة', value: eur(teacherRemainingTotal || 0), trend: 'متبقي', trendNote: 'مستحقات الأساتذة', positive: false, icon: WalletCards, tone: 'tone-users' },
                ]} />
                <TodayScheduleList
                    entries={adminTodayClasses.map((item) => ({
                        id: item.id,
                        title: item.subject || 'قسم',
                        subtitle: `الأستاذ: ${item.teacher?.first_name || ''} ${item.teacher?.last_name || ''}`.trim(),
                        meta: `${item.classroom?.name || '---'} - ${item.time || '--:--'} - ${(item.enrollments || []).length} طالب`,
                        icon: Briefcase,
                    }))}
                    emptyText="لا توجد حصص مجدولة اليوم."
                    title="حصص اليوم"
                    subtitle={`برنامج ${toArWeekday(todayWeekday)}`}
                />
                <Charts charts={dash?.charts} />
            </>
        );
    }
    if (page === 'students') return (
        <>
            <section className="surface">
                <div className="section-head compact">
                    <div>
                        <h3>فلاتر الطلاب</h3>
                        <p>حدد الطور والسنة والاسم.</p>
                    </div>
                </div>
                <button className="inline-button mobile-filter-toggle" onClick={() => setStudentFiltersOpen((current) => !current)} type="button">{studentFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
                <div className={`class-filters student-filters mobile-collapsible-filters ${studentFiltersOpen ? 'is-open' : ''}`}>
                    <select value={studentFilters.education_level} onChange={(event) => setStudentFilters((current) => ({ ...current, education_level: event.target.value, academic_year: 'all' }))}>
                        <option value="all">كل الأطوار</option>
                        {educationLevels.map((level) => <option key={level} value={level}>{toArEducation(level)}</option>)}
                    </select>
                    <select disabled={studentFilters.education_level === 'all'} value={studentFilters.academic_year} onChange={(event) => setStudentFilters((current) => ({ ...current, academic_year: event.target.value }))}>
                        <option value="all">كل السنوات</option>
                        {studentYears.map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                    <input placeholder="الاسم" value={studentFilters.first_name} onChange={(event) => setStudentFilters((current) => ({ ...current, first_name: event.target.value }))} />
                    <input placeholder="اللقب" value={studentFilters.last_name} onChange={(event) => setStudentFilters((current) => ({ ...current, last_name: event.target.value }))} />
                    <input type="date" value={studentFilters.birth_date} onChange={(event) => setStudentFilters((current) => ({ ...current, birth_date: event.target.value }))} />
                </div>
            </section>
            <Table title="إدارة الطلاب" entityTitle="طالب" resource="students" cols={['الاسم', 'تاريخ الميلاد', 'الطور', 'السنة', 'الهاتف', 'الحالة']} items={filteredStudents} meta={data.studentsMeta} paging={tablePaging?.students} onPageChange={(pageValue, perPageValue) => onPaginate('students', pageValue, perPageValue)} row={(x) => [`${x.first_name} ${x.last_name}`, dateOnly(x.birth_date), toArEducation(x.education_level), x.academic_year, x.phone, <Pill value={x.status} />]} onEdit={onEdit} onDel={onDel} extraAction={(x) => onAct(`/students/${x.id}/create-account`, {})} canExtraAction={(x) => !x.user_id} extraActionLabel="إنشاء حساب" />;
        </>
    );
    if (page === 'teachers') return (
        <>
            <section className="surface">
                <div className="section-head compact">
                    <div>
                        <h3>فلاتر الأساتذة</h3>
                        <p>حدد الطور والمادة والاسم.</p>
                    </div>
                </div>
                <button className="inline-button mobile-filter-toggle" onClick={() => setTeacherFiltersOpen((current) => !current)} type="button">{teacherFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
                <div className={`class-filters teacher-admin-filters mobile-collapsible-filters ${teacherFiltersOpen ? 'is-open' : ''}`}>
                    <select value={teacherFilters.education_level} onChange={(event) => setTeacherFilters((current) => ({ ...current, education_level: event.target.value }))}>
                        <option value="all">كل الأطوار</option>
                        {educationLevels.map((level) => <option key={level} value={level}>{toArEducation(level)}</option>)}
                    </select>
                    <input placeholder="اسم المادة" value={teacherFilters.subject} onChange={(event) => setTeacherFilters((current) => ({ ...current, subject: event.target.value }))} />
                    <input placeholder="اسم الأستاذ" value={teacherFilters.name} onChange={(event) => setTeacherFilters((current) => ({ ...current, name: event.target.value }))} />
                    <input type="date" value={teacherFilters.birth_date} onChange={(event) => setTeacherFilters((current) => ({ ...current, birth_date: event.target.value }))} />
                </div>
            </section>
            <Table title="إدارة الأساتذة" entityTitle="أستاذ" resource="teachers" cols={['الاسم', 'المادة', 'تاريخ الميلاد', 'الطور', 'الهاتف', 'العنوان', 'الحالة']} items={filteredTeachers} meta={data.teachersMeta} paging={tablePaging?.teachers} onPageChange={(pageValue, perPageValue) => onPaginate('teachers', pageValue, perPageValue)} row={(x) => [`${x.first_name} ${x.last_name}`, x.subject || x.course || '-', dateOnly(x.birth_date), toArEducation(x.education_level), x.phone, x.address, <Pill value={x.status} />]} onEdit={onEdit} onDel={onDel} extraAction={(x) => onAct(`/teachers/${x.id}/create-account`, {})} canExtraAction={(x) => !x.user_id} extraActionLabel="إنشاء حساب" secondaryAction={openTeacherFinancials} secondaryActionLabel="تفاصيل" />
            {teacherFinancials && <TeacherFinancialsModal data={teacherFinancials} onAct={onAct} onClose={() => setTeacherFinancials(null)} onReload={async () => {
                try {
                    const res = await api.get(`/teachers/${teacherFinancials.teacher.id}/financials`);
                    setTeacherFinancials({ ...res.data, _loading: false, _error: '' });
                } catch (error) {
                    setTeacherFinancials((current) => ({ ...(current || {}), _loading: false, _error: error?.response?.data?.message || 'فشل تحديث تفاصيل الأستاذ.' }));
                }
            }} />}
        </>
    );
    if (page === 'classrooms') return <Table title="إدارة القاعات" entityTitle="قاعة" resource="classrooms" cols={['القاعة', 'السعة', 'الطابق', 'الحالة']} items={data.classrooms} meta={data.classroomsMeta} paging={tablePaging?.classrooms} onPageChange={(pageValue, perPageValue) => onPaginate('classrooms', pageValue, perPageValue)} row={(x) => [x.name, x.capacity, x.floor, <Pill value={x.status} />]} onEdit={onEdit} onDel={onDel} />;
    if (page === 'classes') {
        return (
            <>
                <section className="surface">
                    <div className="section-head">
                        <div>
                            <h3>إدارة الأقسام</h3>
                            <p>بطاقات تعرض الأستاذ، القاعة، والتوقيت.</p>
                        </div>
                        <button className="primary-button" onClick={() => onEdit({ resource: 'classes', title: 'قسم', data: null })} type="button">إضافة قسم</button>
                    </div>

                    <button className="inline-button mobile-filter-toggle" onClick={() => setClassFiltersOpen((current) => !current)} type="button">{classFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
                    <div className={`class-filters mobile-collapsible-filters ${classFiltersOpen ? 'is-open' : ''}`}>
                        <select value={classFilters.education_level} onChange={(event) => setClassFilters((current) => ({ ...current, education_level: event.target.value, academic_year: 'all' }))}>
                            <option value="all">كل الأطوار</option>
                            {educationLevels.map((level) => <option key={level} value={level}>{toArEducation(level)}</option>)}
                        </select>
                        <select disabled={classFilters.education_level === 'all'} value={classFilters.academic_year} onChange={(event) => setClassFilters((current) => ({ ...current, academic_year: event.target.value }))}>
                            <option value="all">كل السنوات</option>
                            {classYears.map((year) => <option key={year} value={year}>{year}</option>)}
                        </select>
                        <select value={classFilters.teacher_id} onChange={(event) => setClassFilters((current) => ({ ...current, teacher_id: event.target.value }))}>
                            <option value="all">كل الأساتذة</option>
                            {teacherOptions.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.first_name} {teacher.last_name}</option>)}
                        </select>
                        <select value={classFilters.classroom_id} onChange={(event) => setClassFilters((current) => ({ ...current, classroom_id: event.target.value }))}>
                            <option value="all">كل القاعات</option>
                            {classroomOptions.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                        </select>
                        <select value={classFilters.day} onChange={(event) => setClassFilters((current) => ({ ...current, day: event.target.value }))}>
                            <option value="all">كل الأيام</option>
                            {weekdays.map((day) => <option key={day} value={day}>{toArWeekday(day)}</option>)}
                        </select>
                        <input placeholder="الوقت (HH:MM)" value={classFilters.time} onChange={(event) => setClassFilters((current) => ({ ...current, time: event.target.value }))} />
                    </div>

                    <div className="card-grid">
                        {filteredClasses.map((x, index) => (
                            <article className="class-card" key={x.id}>
                                <div className="class-card-media">
                                    <img alt={x.subject} src={getClassCardImage(x.subject, index)} />
                                </div>
                                <div className="class-card-top"><span className="badge">{toArEducation(x.education_level)}</span><Pill value={x.status} /></div>
                                <h4>{x.subject}</h4>
                                <p>{x.teacher?.first_name} {x.teacher?.last_name}</p>
                                <dl className="metric-list">
                                    <div><dt>السنة</dt><dd>{x.academic_year}</dd></div>
                                    <div><dt>القاعة</dt><dd>{x.classroom?.name}</dd></div>
                                    <div><dt>اليوم</dt><dd>{toArWeekday(x.day)}</dd></div>
                                    <div><dt>الوقت</dt><dd>{x.time}</dd></div>
                                </dl>
                                <div className="card-actions action-icon-row">
                                    <button className="action-icon-btn" title={selected?.id === x.id ? 'إخفاء' : 'عرض'} aria-label="عرض" onClick={() => onClass(x.id)} type="button"><FileText size={16} /></button>
                                    <button className="action-icon-btn" title="تعديل" aria-label="تعديل" onClick={() => onEdit({ resource: 'classes', title: 'قسم', data: x })} type="button"><Pencil size={16} /></button>
                                    <button className="action-icon-btn" title="إضافة طالب" aria-label="إضافة طالب" onClick={() => setEnrollClass(x)} type="button"><UserPlus size={16} /></button>
                                    <button className="action-icon-btn danger" title="حذف" aria-label="حذف" onClick={() => onDel('classes', x.id)} type="button"><Trash2 size={16} /></button>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>

                {selected && (
                    <section className="detail-panel">
                        <div className="section-head">
                            <div>
                                <h3>تفاصيل القسم: {selected.subject}</h3>
                                <p>كل معلومات القسم والطلاب المسجلين فيه.</p>
                            </div>
                        </div>

                        <div className="class-details-grid">
                            <div className="inline-card">
                                <h4>الأستاذ</h4>
                                <p>{selected.teacher?.first_name} {selected.teacher?.last_name}</p>
                            </div>
                            <div className="inline-card">
                                <h4>التوقيت</h4>
                                <p>{toArWeekday(selected.day)} عند {selected.time}</p>
                            </div>
                            <div className="inline-card">
                                <h4>القاعة</h4>
                                <p>{selected.classroom?.name || '-'}</p>
                            </div>
                            <div className="inline-card">
                                <h4>الطور / السنة</h4>
                                <p>{toArEducation(selected.education_level)} / {selected.academic_year}</p>
                            </div>
                            <div className="inline-card">
                                <h4>الحصص</h4>
                                <p>{selected.sessions_per_week} / أسبوع، {selected.sessions_per_month} / شهر</p>
                            </div>
                            <div className="inline-card">
                                <h4>الحالة</h4>
                                <p><Pill value={selected.status} /></p>
                            </div>
                        </div>

                        <div className="inline-card">
                            <h4>طريقة دفع الأستاذ</h4>
                            <p>{selected.payment_method === 'payment_per_session' ? 'دفع لكل حصة' : selected.payment_method === 'payment_per_month' ? 'دفع شهري' : 'دفع لكل طالب حاضر'}</p>
                            {selected.payment_method === 'payment_per_session' && <p>المبلغ: {selected.teacher_session_rate}</p>}
                            {selected.payment_method === 'payment_per_month' && <p>المبلغ: {selected.teacher_monthly_rate}</p>}
                            {selected.payment_method === 'payment_per_student_present' && <p>المبلغ: {selected.teacher_student_rate}</p>}
                        </div>

                        <div className="inline-card">
                            <div className="section-head compact">
                                <div>
                                    <h4>سجل الحصص</h4>
                                    <p>أضف حصة جديدة وسجّل حضور أو غياب كل طالب.</p>
                                </div>
                                <button className="primary-button" onClick={() => setAttendanceClass(selected)} type="button">تسجيل الحضور</button>
                            </div>
                        </div>

                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>الطالب</th>
                                        <th>تاريخ الميلاد</th>
                                        <th>الهاتف</th>
                                        <th>القسط الشهري</th>
                                        <th>حالة التسجيل</th>
                                        <th>تاريخ التسجيل</th>
                                        <th>الإجراءات</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(selected.enrollments || []).map((enrollment) => (
                                        <tr key={enrollment.id}>
                                            <td>{enrollment.student?.first_name} {enrollment.student?.last_name}</td>
                                            <td>{enrollment.student?.birth_date}</td>
                                            <td>{enrollment.student?.phone}</td>
                                            <td>{Number(enrollment.monthly_fee) > 0 ? eur(enrollment.monthly_fee) : 'مجاني'}</td>
                                            <td><Pill value={enrollment.status} /></td>
                                            <td>{String(enrollment.enrolled_at || '').slice(0, 10)}</td>
                                            <td>
                                                <button className="inline-button" onClick={() => setPricingEnrollment(enrollment)} type="button">تعديل</button>
                                                <button className="inline-button danger" onClick={() => onAct(`/classes/${selected.id}/students/${enrollment.id}/remove`, {})} type="button">حذف</button>
                                                <button className="inline-button" onClick={() => onAct(`/classes/${selected.id}/students/${enrollment.id}/status`, { status: enrollment.status === 'active' ? 'inactive' : 'active' })} type="button">{enrollment.status === 'active' ? 'تعليق' : 'تفعيل'}</button>
                                            </td>
                                        </tr>
                                    ))}
                                    {(selected.enrollments || []).length === 0 && (
                                        <tr><td colSpan="7">لا يوجد طلاب مسجلون في هذا القسم.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {enrollClass && <ClassEnrollmentModal onAct={onAct} onClose={() => setEnrollClass(null)} schoolClass={enrollClass} students={allStudents} />}
                {attendanceClass && (
                    <SessionHistoryModal
                        schoolClass={attendanceClass}
                        onAct={onAct}
                        onClose={() => setAttendanceClass(null)}
                        onRefresh={refreshAttendanceClass}
                    />
                )}
                {pricingEnrollment && selected && <EnrollmentPricingModal enrollment={pricingEnrollment} onAct={onAct} onClose={() => setPricingEnrollment(null)} schoolClass={selected} />}
            </>
        );
    }
    return <AdminReportsSection classes={data.classes} />;
}

function ClassEnrollmentModal({ schoolClass, students, onAct, onClose }) {
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [filters, setFilters] = useState({ education_level: 'all', academic_year: 'all', first_name: '', last_name: '', birth_date: '', payment_mode: 'paid', monthly_fee: 180 });
    const yearOptions = filters.education_level === 'all' ? [] : (academicYearsByLevel[filters.education_level] || []);

    const filteredStudents = useMemo(() => {
        return students.filter((student) => {
            if (filters.education_level !== 'all' && student.education_level !== filters.education_level) return false;
            if (filters.academic_year !== 'all' && student.academic_year !== filters.academic_year) return false;
            if (filters.first_name && !student.first_name.toLowerCase().includes(filters.first_name.toLowerCase())) return false;
            if (filters.last_name && !student.last_name.toLowerCase().includes(filters.last_name.toLowerCase())) return false;
            if (filters.birth_date && student.birth_date !== filters.birth_date) return false;
            return true;
        });
    }, [students, filters]);

    async function enroll(studentId) {
        await onAct(`/classes/${schoolClass.id}/students`, {
            student_id: Number(studentId),
            payment_mode: filters.payment_mode,
            monthly_fee: filters.payment_mode === 'free' ? 0 : Number(filters.monthly_fee || 0),
            status: 'active',
        });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>إضافة طالب إلى {schoolClass.subject}</h3>
                        <p>اختر الطالب ثم اضغط إضافة.</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>

                <button className="inline-button mobile-filter-toggle" onClick={() => setMobileFiltersOpen((current) => !current)} type="button">{mobileFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
                <div className={`enroll-grid mobile-collapsible-filters ${mobileFiltersOpen ? 'is-open' : ''}`}>
                    <select value={filters.education_level} onChange={(event) => setFilters((current) => ({ ...current, education_level: event.target.value, academic_year: 'all' }))}>
                        <option value="all">كل الأطوار</option>
                        {educationLevels.map((level) => <option key={level} value={level}>{toArEducation(level)}</option>)}
                    </select>
                    <select disabled={filters.education_level === 'all'} value={filters.academic_year} onChange={(event) => setFilters((current) => ({ ...current, academic_year: event.target.value }))}>
                        <option value="all">كل السنوات</option>
                        {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                    <input placeholder="الاسم" value={filters.first_name} onChange={(event) => setFilters((current) => ({ ...current, first_name: event.target.value }))} />
                    <input placeholder="اللقب" value={filters.last_name} onChange={(event) => setFilters((current) => ({ ...current, last_name: event.target.value }))} />
                    <input type="date" value={filters.birth_date} onChange={(event) => setFilters((current) => ({ ...current, birth_date: event.target.value }))} />
                    <select value={filters.payment_mode} onChange={(event) => setFilters((current) => ({ ...current, payment_mode: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="free">مجاني</option>
                    </select>
                    {filters.payment_mode === 'paid' && <input min="0" placeholder="القسط الشهري" type="number" value={filters.monthly_fee} onChange={(event) => setFilters((current) => ({ ...current, monthly_fee: event.target.value }))} />}
                </div>

                <div className="table-wrap enroll-table">
                    <table>
                        <thead>
                            <tr>
                                <th>الاسم</th>
                                <th>اللقب</th>
                                <th>تاريخ الميلاد</th>
                                <th>الطور</th>
                                <th>السنة</th>
                                <th>الحالة</th>
                                <th>الإجراء</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredStudents.map((student) => (
                                <tr key={student.id}>
                                    <td>{student.first_name}</td>
                                    <td>{student.last_name}</td>
                                    <td>{student.birth_date}</td>
                                    <td>{toArEducation(student.education_level)}</td>
                                    <td>{student.academic_year}</td>
                                    <td><Pill value={student.status} /></td>
                                    <td><button className="primary-button enroll-action" onClick={() => enroll(student.id)} type="button">إضافة</button></td>
                                </tr>
                            ))}
                            {filteredStudents.length === 0 && (
                                <tr>
                                    <td colSpan="7">لا توجد نتائج مطابقة.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function EnrollmentPricingModal({ schoolClass, enrollment, onAct, onClose }) {
    const [form, setForm] = useState({
        payment_mode: Number(enrollment.monthly_fee) > 0 ? 'paid' : 'free',
        monthly_fee: Number(enrollment.monthly_fee || 0),
    });

    async function submit() {
        await onAct(`/classes/${schoolClass.id}/students/${enrollment.id}/pricing`, {
            payment_mode: form.payment_mode,
            monthly_fee: form.payment_mode === 'free' ? 0 : Number(form.monthly_fee || 0),
        });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div>
                        <h3>تعديل تسعيرة الطالب</h3>
                        <p>{enrollment.student?.first_name} {enrollment.student?.last_name}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <select value={form.payment_mode} onChange={(event) => setForm((current) => ({ ...current, payment_mode: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="free">مجاني</option>
                    </select>
                    {form.payment_mode === 'paid' && <input min="0" placeholder="القسط الشهري" type="number" value={form.monthly_fee} onChange={(event) => setForm((current) => ({ ...current, monthly_fee: event.target.value }))} />}
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ</button>
            </div>
        </div>
    );
}

function SessionAttendanceModal({ schoolClass, onAct, onClose }) {
    const [form, setForm] = useState({
        session_date: new Date().toISOString().slice(0, 10),
        started_at: '17:00',
        ended_at: '',
        topic: '',
    });
    const [entries, setEntries] = useState(() =>
        (schoolClass.enrollments || []).map((enrollment) => ({
            enrollment_id: enrollment.id,
            student_id: enrollment.student_id,
            student_name: `${enrollment.student?.first_name || ''} ${enrollment.student?.last_name || ''}`.trim(),
            enrollment_status: enrollment.status,
            monthly_fee: Number(enrollment.monthly_fee || 0),
            status: 'attended',
        }))
    );

    const activeEntries = entries.filter((item) => item.enrollment_status === 'active');
    const sessionsPerMonth = Math.max(Number(schoolClass.sessions_per_month || 0), 1);
    const presentCount = activeEntries.filter((item) => item.status === 'attended').length;
    const absentCount = activeEntries.filter((item) => item.status === 'absent').length;
    const paymentMethod = schoolClass.payment_method;
    const ratePerStudent = Number(schoolClass.teacher_student_rate || 0);
    const ratePerSession = Number(schoolClass.teacher_session_rate || 0);
    const monthlyRate = Number(schoolClass.teacher_monthly_rate || 0);

    const teacherPartPreview = (() => {
        if (paymentMethod === 'payment_per_session') return ratePerSession;
        if (paymentMethod === 'payment_per_month') return monthlyRate / sessionsPerMonth;
        if (paymentMethod === 'payment_per_student_present') return presentCount * ratePerStudent;
        return 0;
    })();
    const studentsGeneratedPreview = activeEntries
        .filter((item) => item.status === 'attended')
        .reduce((sum, item) => sum + (item.monthly_fee > 0 ? item.monthly_fee / sessionsPerMonth : 0), 0);

    async function submit() {
        await onAct(`/classes/${schoolClass.id}/sessions/with-attendance`, {
            session_date: form.session_date,
            started_at: form.started_at,
            ended_at: form.ended_at || null,
            topic: form.topic || null,
            entries: entries.map((item) => ({
                student_id: item.student_id,
                status: item.status === 'absent' ? 'absent' : 'attended',
            })),
        });
        onClose();
    }

    function setStatus(studentId, status) {
        setEntries((current) => current.map((item) => (item.student_id === studentId ? { ...item, status } : item)));
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>تسجيل الحضور - {schoolClass.subject}</h3>
                        <p>اختر التاريخ والوقت ثم حدّد حضور أو غياب كل طالب.</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>

                <div className="attendance-summary">
                    <article className="inline-card attendance-stat amount-pulse">
                        <h4>المبلغ الإجمالي للحصة</h4>
                        <strong>{eur(teacherPartPreview + studentsGeneratedPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat amount-pulse">
                        <h4>حصة الأستاذ</h4>
                        <strong>{eur(teacherPartPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat">
                        <h4>إجمالي مساهمة الطلبة</h4>
                        <strong>{eur(studentsGeneratedPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat">
                        <h4>الحضور / الغياب</h4>
                        <strong>{presentCount} / {absentCount}</strong>
                    </article>
                </div>
                <div className="inline-card">
                    <p>
                        طريقة الدفع: {paymentMethod === 'payment_per_session' ? 'لكل حصة' : paymentMethod === 'payment_per_month' ? 'شهري' : 'لكل طالب حاضر'}
                    </p>
                    {paymentMethod === 'payment_per_month' && <p>عدد الحصص في الشهر: {sessionsPerMonth}</p>}
                    {paymentMethod === 'payment_per_student_present' && <p>سعر الطالب الحاضر: {eur(ratePerStudent)}</p>}
                </div>

                <div className="enroll-grid">
                    <input type="date" value={form.session_date} onChange={(event) => setForm((current) => ({ ...current, session_date: event.target.value }))} />
                    <input placeholder="وقت البداية (HH:MM)" value={form.started_at} onChange={(event) => setForm((current) => ({ ...current, started_at: event.target.value }))} />
                    <input placeholder="وقت النهاية (اختياري)" value={form.ended_at} onChange={(event) => setForm((current) => ({ ...current, ended_at: event.target.value }))} />
                    <input className="attendance-topic" placeholder="عنوان الحصة (اختياري)" value={form.topic} onChange={(event) => setForm((current) => ({ ...current, topic: event.target.value }))} />
                </div>

                <div className="table-wrap enroll-table">
                    <table>
                        <thead>
                            <tr>
                                <th>الطالب</th>
                                <th>القسط الشهري</th>
                                <th>حصة الجلسة</th>
                                <th>الحالة</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activeEntries.map((item) => (
                                <tr key={item.student_id}>
                                    <td>{item.student_name}</td>
                                    <td>{item.monthly_fee > 0 ? eur(item.monthly_fee) : 'مجاني'}</td>
                                    <td>{item.monthly_fee > 0 && item.status === 'attended' ? eur(item.monthly_fee / sessionsPerMonth) : eur(0)}</td>
                                    <td>
                                        <div className="attendance-actions">
                                            <button className={`inline-button present-btn ${item.status === 'attended' ? 'active-pill' : ''}`} onClick={() => setStatus(item.student_id, 'attended')} type="button">حاضر</button>
                                            <button className={`inline-button danger absent-btn ${item.status === 'absent' ? 'active-pill' : ''}`} onClick={() => setStatus(item.student_id, 'absent')} type="button">غائب</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {activeEntries.length === 0 && (
                                <tr><td colSpan="4">لا يوجد طلاب مسجلون.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="inline-action-row">
                    <button className="primary-button" onClick={submit} type="button">حفظ الحضور</button>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
            </div>
        </div>
    );
}

function SessionAttendanceEditModal({ schoolClass, session, onAct, onClose }) {
    const enrollments = schoolClass.enrollments || [];
    const enrollmentMap = useMemo(() => {
        const map = new Map();
        enrollments.forEach((enrollment) => {
            map.set(enrollment.student_id, enrollment);
        });
        return map;
    }, [enrollments]);
    const [entries, setEntries] = useState(() => {
        const attendanceRows = session?.attendance || [];
        if (attendanceRows.length) {
            return attendanceRows.map((row) => {
                const enrollment = enrollmentMap.get(row.student_id);
                const student = row.student || enrollment?.student || {};
                return {
                    student_id: row.student_id,
                    student_name: `${student.first_name || ''} ${student.last_name || ''}`.trim(),
                    enrollment_status: enrollment?.status || 'active',
                    monthly_fee: Number(enrollment?.monthly_fee || 0),
                    status: row.status === 'absent' ? 'absent' : 'attended',
                    amount_paid: Number(row.amount_paid || 0),
                };
            });
        }
        return enrollments.map((enrollment) => ({
            student_id: enrollment.student_id,
            student_name: `${enrollment.student?.first_name || ''} ${enrollment.student?.last_name || ''}`.trim(),
            enrollment_status: enrollment.status,
            monthly_fee: Number(enrollment.monthly_fee || 0),
            status: 'attended',
            amount_paid: 0,
        }));
    });

    const visibleEntries = entries;
    const sessionsPerMonth = Math.max(Number(schoolClass.sessions_per_month || 0), 1);
    const presentCount = visibleEntries.filter((item) => item.status === 'attended').length;
    const absentCount = visibleEntries.filter((item) => item.status === 'absent').length;
    const paymentMethod = schoolClass.payment_method;
    const ratePerStudent = Number(schoolClass.teacher_student_rate || 0);
    const ratePerSession = Number(schoolClass.teacher_session_rate || 0);
    const monthlyRate = Number(schoolClass.teacher_monthly_rate || 0);

    const teacherPartPreview = (() => {
        if (paymentMethod === 'payment_per_session') return ratePerSession;
        if (paymentMethod === 'payment_per_month') return monthlyRate / sessionsPerMonth;
        if (paymentMethod === 'payment_per_student_present') return presentCount * ratePerStudent;
        return 0;
    })();
    const studentsGeneratedPreview = visibleEntries
        .filter((item) => item.status === 'attended')
        .reduce((sum, item) => sum + (item.monthly_fee > 0 ? item.monthly_fee / sessionsPerMonth : 0), 0);

    function setStatus(studentId, status) {
        setEntries((current) => current.map((item) => (item.student_id === studentId ? { ...item, status } : item)));
    }

    async function submit() {
        const payloadEntries = entries.map((item) => {
            const feeAmount = item.status === 'attended' ? (item.monthly_fee > 0 ? item.monthly_fee / sessionsPerMonth : 0) : 0;
            const amountPaid = item.status === 'absent' ? 0 : Number(item.amount_paid || 0);
            const paymentStatus = feeAmount === 0 ? 'paid' : amountPaid >= feeAmount ? 'paid' : 'unpaid';
            return {
                student_id: item.student_id,
                status: item.status === 'absent' ? 'absent' : 'attended',
                fee_amount: Number(feeAmount.toFixed(2)),
                amount_paid: amountPaid,
                payment_status: paymentStatus,
            };
        });
        await onAct(`/sessions/${session.id}/attendance`, { entries: payloadEntries });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>تعديل الحضور - {schoolClass.subject}</h3>
                        <p>{session?.session_date} {session?.started_at || ''} {session?.topic ? `- ${session.topic}` : ''}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>

                <div className="attendance-summary">
                    <article className="inline-card attendance-stat amount-pulse">
                        <h4>المبلغ الإجمالي للحصة</h4>
                        <strong>{eur(teacherPartPreview + studentsGeneratedPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat amount-pulse">
                        <h4>حصة الأستاذ</h4>
                        <strong>{eur(teacherPartPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat">
                        <h4>إجمالي مساهمة الطلبة</h4>
                        <strong>{eur(studentsGeneratedPreview)}</strong>
                    </article>
                    <article className="inline-card attendance-stat">
                        <h4>الحضور / الغياب</h4>
                        <strong>{presentCount} / {absentCount}</strong>
                    </article>
                </div>
                <div className="inline-card">
                    <p>
                        طريقة الدفع: {paymentMethod === 'payment_per_session' ? 'لكل حصة' : paymentMethod === 'payment_per_month' ? 'شهري' : 'لكل طالب حاضر'}
                    </p>
                    {paymentMethod === 'payment_per_month' && <p>عدد الحصص في الشهر: {sessionsPerMonth}</p>}
                    {paymentMethod === 'payment_per_student_present' && <p>سعر الطالب الحاضر: {eur(ratePerStudent)}</p>}
                </div>

                <div className="table-wrap enroll-table">
                    <table>
                        <thead>
                            <tr>
                                <th>الطالب</th>
                                <th>القسط الشهري</th>
                                <th>حصة الجلسة</th>
                                <th>الحالة</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleEntries.map((item) => (
                                <tr key={item.student_id}>
                                    <td>{item.student_name}</td>
                                    <td>{item.monthly_fee > 0 ? eur(item.monthly_fee) : 'مجاني'}</td>
                                    <td>{item.monthly_fee > 0 && item.status === 'attended' ? eur(item.monthly_fee / sessionsPerMonth) : eur(0)}</td>
                                    <td>
                                        <div className="attendance-actions">
                                            <button className={`inline-button present-btn ${item.status === 'attended' ? 'active-pill' : ''}`} onClick={() => setStatus(item.student_id, 'attended')} type="button">حاضر</button>
                                            <button className={`inline-button danger absent-btn ${item.status === 'absent' ? 'active-pill' : ''}`} onClick={() => setStatus(item.student_id, 'absent')} type="button">غائب</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {visibleEntries.length === 0 && (
                                <tr><td colSpan="4">لا يوجد طلاب مسجلون.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="inline-action-row">
                    <button className="primary-button" onClick={submit} type="button">حفظ التعديلات</button>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
            </div>
        </div>
    );
}

function SessionHistoryModal({ schoolClass, onAct, onClose, onRefresh }) {
    const currentYear = new Date().getFullYear();
    const [filters, setFilters] = useState({ year: currentYear, month: 'all', title: '' });
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [addSessionOpen, setAddSessionOpen] = useState(false);
    const [editSession, setEditSession] = useState(null);

    const monthOptions = [
        { value: 'all', label: 'كل الشهور' },
        { value: '1', label: 'يناير' },
        { value: '2', label: 'فبراير' },
        { value: '3', label: 'مارس' },
        { value: '4', label: 'أبريل' },
        { value: '5', label: 'مايو' },
        { value: '6', label: 'يونيو' },
        { value: '7', label: 'يوليو' },
        { value: '8', label: 'أغسطس' },
        { value: '9', label: 'سبتمبر' },
        { value: '10', label: 'أكتوبر' },
        { value: '11', label: 'نوفمبر' },
        { value: '12', label: 'ديسمبر' },
    ];

    const sessions = useMemo(() => {
        const list = [...(schoolClass.sessions || [])];
        return list.sort((a, b) => String(b.session_date || '').localeCompare(String(a.session_date || '')));
    }, [schoolClass.sessions]);

    const filteredSessions = useMemo(() => {
        return sessions.filter((session) => {
            const rawDate = String(session?.session_date || '').slice(0, 10);
            if (!rawDate) return false;
            const date = new Date(`${rawDate}T00:00:00`);
            if (Number.isNaN(date.getTime())) return false;
            if (filters.year && date.getFullYear() !== Number(filters.year)) return false;
            if (filters.month !== 'all' && date.getMonth() + 1 !== Number(filters.month)) return false;
            if (filters.title && !String(session.topic || '').toLowerCase().includes(filters.title.toLowerCase())) return false;
            return true;
        });
    }, [sessions, filters]);

    async function refreshFilters() {
        setFilters({ year: currentYear, month: 'all', title: '' });
        if (onRefresh) await onRefresh();
    }

    function changeYear(delta) {
        setFilters((current) => ({ ...current, year: Number(current.year || currentYear) + delta }));
    }

    return (
        <>
            <div className="modal-backdrop">
                <div className="modal-panel">
                    <div className="section-head compact">
                        <div>
                            <h3>سجل الحصص - {schoolClass.subject}</h3>
                            <p>راجع الحصص السابقة أو أضف حصة جديدة.</p>
                        </div>
                        <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                    </div>

                    <div className="session-history-actions">
                        <button className="primary-button" onClick={() => setAddSessionOpen(true)} type="button">إضافة حصة</button>
                        <button className="inline-button" onClick={refreshFilters} type="button">تحديث</button>
                        <button className="inline-button mobile-filter-toggle" onClick={() => setMobileFiltersOpen((current) => !current)} type="button">
                            {mobileFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}
                        </button>
                    </div>

                    <div className={`session-filters mobile-collapsible-filters ${mobileFiltersOpen ? 'is-open' : ''}`}>
                        <div className="session-filter-year">
                            <button className="inline-button" onClick={() => changeYear(-1)} type="button"><ArrowDown size={16} /></button>
                            <input
                                type="number"
                                value={filters.year}
                                onChange={(event) => setFilters((current) => ({ ...current, year: event.target.value }))}
                            />
                            <button className="inline-button" onClick={() => changeYear(1)} type="button"><ArrowUp size={16} /></button>
                        </div>
                        <select value={filters.month} onChange={(event) => setFilters((current) => ({ ...current, month: event.target.value }))}>
                            {monthOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                        <input placeholder="عنوان الحصة" value={filters.title} onChange={(event) => setFilters((current) => ({ ...current, title: event.target.value }))} />
                    </div>

                    <div className="session-history-list">
                        {filteredSessions.map((session) => {
                            const attendanceRows = session.attendance || [];
                            const presentCount = attendanceRows.filter((row) => row.status === 'attended').length;
                            const absentCount = attendanceRows.filter((row) => row.status === 'absent').length;
                            const dateLabel = String(session.session_date || '').slice(0, 10);
                            return (
                                <article className="session-history-card" key={session.id}>
                                    <div className="session-history-main">
                                        <h4>{session.topic || 'حصة بدون عنوان'}</h4>
                                        <p>{dateLabel} {session.started_at || ''}</p>
                                        <span>الحضور: {presentCount} / الغياب: {absentCount}</span>
                                    </div>
                                    <div className="session-history-meta">
                                        <button className="inline-button" onClick={() => setEditSession(session)} type="button">تعديل الحضور</button>
                                    </div>
                                </article>
                            );
                        })}
                        {filteredSessions.length === 0 && (
                            <div className="empty-state">لا توجد حصص مطابقة للفلاتر الحالية.</div>
                        )}
                    </div>
                </div>
            </div>
            {addSessionOpen && (
                <SessionAttendanceModal
                    schoolClass={schoolClass}
                    onAct={onAct}
                    onClose={async () => {
                        setAddSessionOpen(false);
                        if (onRefresh) await onRefresh();
                    }}
                />
            )}
            {editSession && (
                <SessionAttendanceEditModal
                    schoolClass={schoolClass}
                    session={editSession}
                    onAct={onAct}
                    onClose={async () => {
                        setEditSession(null);
                        if (onRefresh) await onRefresh();
                    }}
                />
            )}
        </>
    );
}

function RoleView({ dash, notificationTarget, onClearNotificationTarget, page, selected, teacher, user, classes, onAct, onClass, onOpenNotification, onRefreshClass }) {
    const [attendanceClass, setAttendanceClass] = useState(null);
    const [paymentModal, setPaymentModal] = useState(null);
    const [classFiltersOpen, setClassFiltersOpen] = useState(false);
    const [classFilters, setClassFilters] = useState({ education_level: 'all', academic_year: 'all', class_name: '', day: 'all', time: '' });
    const [studentNotifications, setStudentNotifications] = useState([]);
    const classYears = classFilters.education_level === 'all' ? [] : (academicYearsByLevel[classFilters.education_level] || []);

    const filteredClasses = useMemo(() => {
        return classes.filter((item) => {
            if (classFilters.education_level !== 'all' && item.education_level !== classFilters.education_level) return false;
            if (classFilters.academic_year !== 'all' && item.academic_year !== classFilters.academic_year) return false;
            if (classFilters.class_name && !String(item.subject || '').toLowerCase().includes(classFilters.class_name.toLowerCase())) return false;
            if (classFilters.day !== 'all' && item.day !== classFilters.day) return false;
            if (classFilters.time && !String(item.time || '').startsWith(classFilters.time)) return false;
            return true;
        });
    }, [classes, classFilters]);

    useEffect(() => {
        if (teacher) return;
        setStudentNotifications(dash?.notifications || []);
    }, [teacher, dash?.notifications]);

    async function refreshAttendanceClass() {
        if (!attendanceClass?.id) return null;
        const updated = await onRefreshClass?.(attendanceClass.id);
        if (updated) setAttendanceClass(updated);
        return updated;
    }

    function notificationTypeClass(type) {
        const value = String(type || '').toLowerCase();
        if (value.includes('exercise') || value.includes('تمرين')) return 'notif-type-exercise';
        if (value.includes('lesson') || value.includes('درس') || value.includes('section') || value.includes('عنوان') || value.includes('title')) return 'notif-type-lesson';
        return 'notif-type-lesson';
    }

    async function openNotificationItem(item, index) {
        await onOpenNotification(item);
        setStudentNotifications((current) => current.filter((_, i) => i !== index));
    }

    if (page === 'dashboard') {
        const todayWeekday = getTodayWeekdayKey();
        const todayClasses = (classes || [])
            .filter((item) => item.day === todayWeekday)
            .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));

        if (teacher) {
            return (
                <>
                    <Stats items={[
                        { label: 'الأقسام', value: Number(dash?.stats?.classes || 0), trend: 'الإجمالي', trendNote: 'أقسام مسندة', positive: true, icon: Briefcase, tone: 'tone-money' },
                        { label: 'الطلاب', value: Number(dash?.stats?.students || 0), trend: 'الإجمالي', trendNote: 'طلاب نشطون', positive: true, icon: Users, tone: 'tone-users' },
                        { label: 'مدفوعات الطلاب', value: eur(dash?.stats?.paidStudentFees || 0), trend: 'مدفوع', trendNote: 'تم تحصيلها', positive: true, icon: WalletCards, tone: 'tone-clients' },
                        { label: 'المتبقي على الطلاب', value: eur(dash?.stats?.pendingStudentFees || 0), trend: 'متبقي', trendNote: 'مستحقات', positive: false, icon: UserPlus, tone: 'tone-sales' },
                        { label: 'مدفوعات الأساتذة', value: eur(dash?.stats?.paymentsSent || 0), trend: 'مدفوع', trendNote: 'مستحقات', positive: true, icon: ShoppingCart, tone: 'tone-money' },
                        { label: 'الرصيد المتبقي', value: eur(dash?.stats?.remainingBalance || 0), trend: 'متبقي', trendNote: 'رصيد', positive: false, icon: WalletCards, tone: 'tone-users' },
                    ]} />
                    <TodayScheduleList
                        entries={todayClasses.map((item) => ({
                            id: item.id,
                            title: item.subject || 'قسم',
                            subtitle: `${(item.enrollments || []).length} طالب`,
                            meta: `${item.time || '--:--'} - ${item.classroom?.name || '--'}`,
                            icon: Briefcase,
                        }))}
                        emptyText="لا توجد حصص اليوم."
                        title="حصص اليوم"
                        subtitle={`برنامج ${toArWeekday(todayWeekday)}`}
                    />
                </>
            );
        }

        const paidFees = Number(dash?.stats?.paidFees || 0);
        const remainingFees = Number(dash?.stats?.remainingFees || 0);
        const totalDue = paidFees + remainingFees;
        const pieData = [
            { name: 'Total due', value: totalDue },
            { name: 'Paid', value: paidFees },
            { name: 'Remaining', value: remainingFees },
        ];
        const monthlyAttendance = dash?.charts?.attendanceComparison || [];

        return (
            <>
                <Stats items={[
                    { label: 'الأقسام المسجلة', value: Number(dash?.stats?.enrolledClasses || 0), trend: 'الإجمالي', trendNote: 'أقسام نشطة', positive: true, icon: Briefcase, tone: 'tone-money' },
                    { label: 'الإجمالي المستحق', value: eur(totalDue), trend: 'الإجمالي', trendNote: 'الرسوم', positive: true, icon: WalletCards, tone: 'tone-clients' },
                    { label: 'الرسوم المدفوعة', value: eur(paidFees), trend: 'مدفوع', trendNote: 'الرسوم', positive: true, icon: WalletCards, tone: 'tone-users' },
                    { label: 'الرسوم المتبقية', value: eur(remainingFees), trend: 'متبقي', trendNote: 'الرسوم', positive: false, icon: UserPlus, tone: 'tone-sales' },
                ]} />
                <TodayScheduleList
                    entries={todayClasses.map((item) => ({
                        id: item.id,
                        title: item.subject || 'مادة',
                        subtitle: `الأستاذ: ${item.teacher?.first_name || ''} ${item.teacher?.last_name || ''}`.trim(),
                        meta: `${item.time || '--:--'} - ${item.classroom?.name || '--'}`,
                        icon: Briefcase,
                    }))}
                    emptyText="لا توجد حصص اليوم."
                    title="حصص اليوم"
                    subtitle={`برنامج ${toArWeekday(todayWeekday)}`}
                />
                <div className="chart-grid">
                    <Chart title="ملخص الرسوم"><PieBox data={pieData} /></Chart>
                    <Chart title="الحضور والغياب الشهري"><BarBox data={monthlyAttendance} bars={[['attendance', '#0f766e'], ['absence', '#dc2626']]} /></Chart>
                </div>
                <section className="surface"><div className="section-head"><div><h3>الإشعارات</h3><p>دروس وتمارين جديدة.</p></div></div><div className="notification-list">{studentNotifications.map((x, index) => <div className="notification-item" key={index}><button className="notification-main notif-open-btn" onClick={() => openNotificationItem(x, index)} type="button"><MessageSquare className="notification-icon" size={16} /><span><b className={notificationTypeClass(x.type)}>{x.type}</b>: {x.title} في {x.class}</span></button><button className="notif-dismiss" onClick={() => setStudentNotifications((current) => current.filter((_, i) => i !== index))} type="button">x</button></div>)}{studentNotifications.length === 0 && <div className="notification-item"><div className="notification-main"><MessageSquare className="notification-icon" size={16} /><span>لا توجد إشعارات.</span></div></div>}</div></section>
            </>
        );
    }

    if (page === 'classes') {
        const enrollments = selected?.enrollments || [];
        const attendances = (selected?.sessions || []).flatMap((session) => session.attendance || []);
        const studentPayments = (selected?.payments || []).filter((item) => item.payment_type === 'student_fee');
        const myEnrollment = !teacher
            ? (enrollments.find((item) => Number(item.student?.user_id || 0) === Number(user?.id || 0)) || enrollments[0] || null)
            : null;
        const myAttendances = !teacher && myEnrollment ? attendances.filter((row) => Number(row.student_id) === Number(myEnrollment.student_id)) : [];
        const totalSessions = !teacher ? Number((selected?.sessions || []).length) : 0;
        const attendedSessions = !teacher ? myAttendances.filter((row) => row.status === 'attended').length : 0;
        const absentSessions = !teacher ? myAttendances.filter((row) => row.status === 'absent').length : 0;
        const totalDue = !teacher ? myAttendances.reduce((sum, row) => sum + Number(row.fee_amount || 0), 0) : 0;
        const paidAmount = !teacher && myEnrollment
            ? studentPayments.filter((item) => Number(item.student_id) === Number(myEnrollment.student_id)).reduce((sum, item) => sum + Number(item.amount || 0), 0)
            : 0;
        const pendingAmount = !teacher ? Math.max(totalDue - paidAmount, 0) : 0;
        const studentClassStats = !teacher ? [
            { label: 'إجمالي الحصص', value: totalSessions, trend: 'الإجمالي', trendNote: 'لهذا القسم', positive: true, icon: ListOrdered, tone: 'tone-money' },
            { label: 'حصص الحضور', value: attendedSessions, trend: 'حاضر', trendNote: 'حصص', positive: true, icon: Users, tone: 'tone-users' },
            { label: 'حصص الغياب', value: absentSessions, trend: 'غائب', trendNote: 'حصص', positive: false, icon: UserPlus, tone: 'tone-sales' },
            { label: 'الإجمالي المستحق', value: eur(totalDue), trend: 'مستحق', trendNote: 'القيمة', positive: true, icon: WalletCards, tone: 'tone-clients' },
            { label: 'المدفوع', value: eur(paidAmount), trend: 'مدفوع', trendNote: 'القيمة', positive: true, icon: ShoppingCart, tone: 'tone-money' },
            { label: 'المتبقي', value: eur(pendingAmount), trend: 'متبقي', trendNote: 'القيمة', positive: false, icon: WalletCards, tone: 'tone-users' },
        ] : [];

        return (
            <>
                {!selected && (
                    <section className="surface">
                        <div className="section-head">
                            <div>
                                <h3>الأقسام</h3>
                                <p>بطاقات تعرض القاعة والبرنامج اليومي. تظهر فقط أقسامك.</p>
                            </div>
                        </div>

                        <button className="inline-button mobile-filter-toggle" onClick={() => setClassFiltersOpen((current) => !current)} type="button">{classFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
                        <div className={`class-filters teacher-filters mobile-collapsible-filters ${classFiltersOpen ? 'is-open' : ''}`}>
                            <select value={classFilters.education_level} onChange={(event) => setClassFilters((current) => ({ ...current, education_level: event.target.value, academic_year: 'all' }))}>
                                <option value="all">كل الأطوار</option>
                                {educationLevels.map((level) => <option key={level} value={level}>{toArEducation(level)}</option>)}
                            </select>
                            <select disabled={classFilters.education_level === 'all'} value={classFilters.academic_year} onChange={(event) => setClassFilters((current) => ({ ...current, academic_year: event.target.value }))}>
                                <option value="all">كل السنوات</option>
                                {classYears.map((year) => <option key={year} value={year}>{year}</option>)}
                            </select>
                            <input placeholder="اسم القسم" value={classFilters.class_name} onChange={(event) => setClassFilters((current) => ({ ...current, class_name: event.target.value }))} />
                            <select value={classFilters.day} onChange={(event) => setClassFilters((current) => ({ ...current, day: event.target.value }))}>
                                <option value="all">كل الأيام</option>
                                {weekdays.map((day) => <option key={day} value={day}>{toArWeekday(day)}</option>)}
                            </select>
                            <input placeholder="الوقت (HH:MM)" value={classFilters.time} onChange={(event) => setClassFilters((current) => ({ ...current, time: event.target.value }))} />
                        </div>

                        <div className="card-grid">
                            {filteredClasses.map((x, index) => (
                                <article className="class-card" key={x.id}>
                                    <div className="class-card-media">
                                        <img alt={x.subject} src={getClassCardImage(x.subject, index)} />
                                    </div>
                                    <div className="class-card-top"><span className="badge">{toArEducation(x.education_level)}</span><Pill value={x.status} /></div>
                                    <h4>{x.subject}</h4>
                                    <p>{x.classroom?.name}</p>
                                    <dl className="metric-list">
                                        <div><dt>السنة</dt><dd>{x.academic_year}</dd></div>
                                        <div><dt>اليوم</dt><dd>{toArWeekday(x.day)}</dd></div>
                                        <div><dt>الوقت</dt><dd>{x.time}</dd></div>
                                        <div><dt>الطلاب</dt><dd>{(x.enrollments || []).length}</dd></div>
                                    </dl>
                                    <div className="card-actions">
                                        <button className="inline-button" onClick={() => onClass(x.id)} type="button">عرض</button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                )}

                {selected && (
                    <section className="surface">
                        <div className="section-head">
                            <div><h3>{selected.subject}</h3><p>{selected.classroom?.name} - {toArWeekday(selected.day)} عند {selected.time}</p></div>
                            <div className="content-builder-actions">
                                {teacher && <button className="inline-button" onClick={() => setAttendanceClass(selected)} type="button">تسجيل الحضور</button>}
                                <button className="ghost-button" onClick={() => onClass(selected.id)} type="button"><ArrowLeft size={16} />رجوع</button>
                            </div>
                        </div>
                        {!teacher && (
                            <Stats items={studentClassStats} />
                        )}
                        {teacher && (
                            <div className="table-wrap">
                                <table className="crud-table">
                                    <thead>
                                        <tr>
                                            <th>الطالب</th>
                                            <th>عدد الحصص</th>
                                            <th>المدفوع</th>
                                            <th>المتبقي</th>
                                            <th>الإجراءات</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {enrollments.map((enrollment) => {
                                            const studentAttendances = attendances.filter((row) => row.student_id === enrollment.student_id);
                                            const teacherTotalDue = studentAttendances.reduce((sum, row) => sum + Number(row.fee_amount || 0), 0);
                                            const teacherPaidAmount = studentPayments.filter((item) => item.student_id === enrollment.student_id).reduce((sum, item) => sum + Number(item.amount || 0), 0);
                                            const teacherPendingAmount = Math.max(teacherTotalDue - teacherPaidAmount, 0);
                                            const lastPayment = studentPayments.filter((item) => item.student_id === enrollment.student_id).sort((a, b) => (a.id > b.id ? -1 : 1))[0] || null;

                                            return (
                                                <tr key={enrollment.id}>
                                                    <td data-label="الطالب">{enrollment.student?.first_name} {enrollment.student?.last_name}</td>
                                                    <td data-label="عدد الحصص">{studentAttendances.length}</td>
                                                    <td data-label="المدفوع"><span className="amount-paid">{eur(teacherPaidAmount)}</span></td>
                                                    <td data-label="المتبقي"><span className="amount-pending">{eur(teacherPendingAmount)}</span></td>
                                                    <td data-label="الإجراءات">
                                                        <button className="inline-button" onClick={() => setPaymentModal({ mode: 'create', enrollment, pendingAmount: teacherPendingAmount })} type="button">إضافة دفع</button>
                                                        <button className="inline-button" disabled={!lastPayment} onClick={() => setPaymentModal({ mode: 'detail', enrollment })} type="button">تفاصيل</button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {enrollments.length === 0 && (
                                            <tr><td colSpan="5">لا يوجد طلاب مسجلون في هذا القسم.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                {teacher && attendanceClass && (
                    <SessionHistoryModal
                        schoolClass={attendanceClass}
                        onAct={onAct}
                        onClose={() => setAttendanceClass(null)}
                        onRefresh={refreshAttendanceClass}
                    />
                )}
                {paymentModal && selected && paymentModal.mode === 'create' && <StudentAddPaymentModal modal={paymentModal} onAct={onAct} onClose={() => setPaymentModal(null)} schoolClass={selected} />}
                {paymentModal && selected && paymentModal.mode === 'detail' && <StudentPaymentDetailModal modal={paymentModal} onAct={onAct} onClose={() => setPaymentModal(null)} schoolClass={selected} />}
            </>
        );
    }

    return <LearningWorkspace notificationTarget={notificationTarget} onClearNotificationTarget={onClearNotificationTarget} teacher={teacher} filteredClasses={filteredClasses} onAct={onAct} onClass={onClass} selected={selected} />;
}

function LearningWorkspace({ notificationTarget, onClearNotificationTarget, teacher, filteredClasses, selected, onClass, onAct }) {
    const [unitId, setUnitId] = useState(null);
    const [subunitId, setSubunitId] = useState(null);
    const [sectionId, setSectionId] = useState(null);
    const [unitModalOpen, setUnitModalOpen] = useState(false);
    const [subunitModalOpen, setSubunitModalOpen] = useState(false);
    const [contentModal, setContentModal] = useState(null);
    const [favorites, setFavorites] = useState([]);
    const [showFavorites, setShowFavorites] = useState(false);
    const [openUnitActionId, setOpenUnitActionId] = useState(null);
    const [mobileLayout, setMobileLayout] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 820 : false));

    useEffect(() => {
        setUnitId(null);
        setSubunitId(null);
        setSectionId(null);
    }, [selected?.id]);

    useEffect(() => {
        if (!notificationTarget || !selected?.id) return;
        if (Number(notificationTarget.class_id) !== Number(selected.id)) return;
        if (notificationTarget.unit_id) {
            setUnitId(Number(notificationTarget.unit_id));
        }
        if (notificationTarget.section_id) {
            const targetUnit = (selected.units || []).find((item) => Number(item.id) === Number(notificationTarget.unit_id));
            const targetSubunit = (targetUnit?.subunits || []).find((sub) => (sub.sections || []).some((section) => Number(section.id) === Number(notificationTarget.section_id)));
            if (targetSubunit?.id) setSubunitId(Number(targetSubunit.id));
            setSectionId(Number(notificationTarget.section_id));
        }
        onClearNotificationTarget?.();
    }, [notificationTarget, selected?.id, onClearNotificationTarget]);

    useEffect(() => {
        if (teacher) return;
        api.get('/favorites').then((res) => setFavorites(res.data || [])).catch(() => setFavorites([]));
    }, [teacher, selected?.id]);

    useEffect(() => {
        function syncLayout() {
            setMobileLayout(window.innerWidth <= 820);
        }
        syncLayout();
        window.addEventListener('resize', syncLayout);
        return () => window.removeEventListener('resize', syncLayout);
    }, []);

    const units = selected?.units || [];
    const selectedUnit = units.find((unit) => unit.id === unitId) || null;
    const subunits = selectedUnit?.subunits || [];
    const selectedSubunit = subunits.find((item) => item.id === subunitId) || null;
    const sections = selectedSubunit?.sections || [];
    const selectedSection = sections.find((item) => item.id === sectionId) || null;
    const favoriteItems = useMemo(() => {
        return favorites.map((item) => {
            if (item.lesson) {
                return {
                    id: item.lesson.id,
                    type: 'lesson',
                    title: item.lesson.title,
                    pdf_path: item.lesson.pdf_path,
                    youtube_url: item.lesson.youtube_url,
                    class_name: item.lesson?.unit?.school_class?.subject || item.lesson?.unit?.schoolClass?.subject || '',
                };
            }
            if (item.exercise) {
                return {
                    id: item.exercise.id,
                    type: 'exercise',
                    title: item.exercise.title,
                    pdf_path: item.exercise.pdf_path,
                    youtube_url: item.exercise.youtube_url,
                    class_name: item.exercise?.unit?.school_class?.subject || item.exercise?.unit?.schoolClass?.subject || '',
                };
            }

            return null;
        }).filter(Boolean);
    }, [favorites]);

    async function toggleFavorite(item) {
        await onAct('/favorites/toggle', {
            content_type: item.type,
            content_id: item.id,
        });
        const refreshed = await api.get('/favorites');
        setFavorites(refreshed.data || []);
    }

    async function reorderContents(section, orderedItems) {
        await onAct(`/sections/${section.id}/contents/reorder`, {
            items: orderedItems.map((item) => ({ type: item.type, id: item.id })),
        });
    }

    async function moveContent(section, item, direction) {
        if (!section || !item) return;
        const ordered = unitContents(section);
        const index = ordered.findIndex((entry) => entry.type === item.type && Number(entry.id) === Number(item.id));
        if (index < 0) return;
        const target = direction === 'up' ? index - 1 : index + 1;
        if (target < 0 || target >= ordered.length) return;
        const next = [...ordered];
        [next[index], next[target]] = [next[target], next[index]];
        await onAct(`/sections/${section.id}/contents/reorder`, {
            items: next.map((entry) => ({ type: entry.type, id: entry.id })),
        });
    }

    async function moveUnit(unit, direction) {
        if (!selected?.id || !unit?.id) return;
        const ordered = [...(selected.units || [])].sort((a, b) => Number(a.position || 0) - Number(b.position || 0));
        const index = ordered.findIndex((entry) => Number(entry.id) === Number(unit.id));
        if (index < 0) return;
        const target = direction === 'up' ? index - 1 : index + 1;
        if (target < 0 || target >= ordered.length) return;
        const next = [...ordered];
        [next[index], next[target]] = [next[target], next[index]];
        await onAct(`/classes/${selected.id}/units/reorder`, { units: next.map((entry) => entry.id) });
    }

    function normalizeUrl(value) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
        return `https://${raw}`;
    }

    async function editUnit(unit) {
        const title = window.prompt('عنوان الوحدة', unit.title || '');
        if (!title || !title.trim()) return;
        await onAct(`/units/${unit.id}/update`, { title: title.trim() });
        setOpenUnitActionId(null);
    }

    async function editSubunit(subunit) {
        const title = window.prompt('عنوان الوحدة الفرعية', subunit.title || '');
        if (!title || !title.trim()) return;
        await onAct(`/subunits/${subunit.id}/update`, { title: title.trim() });
        setOpenUnitActionId(null);
    }

    async function deleteUnit(unit) {
        if (!window.confirm(`هل تريد حذف الوحدة "${unit.title}"؟`)) return;
        await onAct(`/units/${unit.id}/delete`, {});
        if (unitId === unit.id) setUnitId(null);
        setOpenUnitActionId(null);
    }

    async function deleteSubunit(subunit) {
        if (!window.confirm(`هل تريد حذف الوحدة الفرعية "${subunit.title}"؟`)) return;
        await onAct(`/subunits/${subunit.id}/delete`, {});
        if (subunitId === subunit.id) setSubunitId(null);
        setOpenUnitActionId(null);
    }

    async function editContent(item) {
        if (item.type === 'section') {
            const title = window.prompt('عنوان', item.title || '');
            if (!title || !title.trim()) return;
            const description = window.prompt('وصف (اختياري)', item.description || '') || '';
            await onAct(`/sections/${item.id}/update`, { title: title.trim(), description: description.trim() || null });
            return;
        }

        const title = window.prompt(`${item.type === 'lesson' ? 'عنوان الدرس' : 'عنوان التمرين'}`, item.title || '');
        if (!title || !title.trim()) return;
        const textContent = window.prompt(item.type === 'lesson' ? 'نص الدرس (اختياري)' : 'نص التمرين (اختياري)', item.description || '') || '';
        const youtube = window.prompt('رابط الفيديو (اختياري)', item.youtube_url || '') || '';
        const clearYoutube = !youtube.trim();
        const clearPdf = window.confirm('هل تريد حذف ملف النص/الـ PDF الحالي؟');
        if (item.type === 'lesson') {
            const payload = new FormData();
            payload.append('title', title.trim());
            payload.append('text_content', textContent.trim());
            if (youtube.trim()) payload.append('youtube_url', normalizeUrl(youtube));
            if (clearYoutube) payload.append('clear_youtube', '1');
            if (clearPdf) payload.append('clear_pdf', '1');
            await onAct(`/lessons/${item.id}/update`, payload);
        } else {
            const solutionText = window.prompt('نص حل التمرين (اختياري)', item.solution_text || '') || '';
            const solutionVideo = window.prompt('رابط فيديو الحل (اختياري)', item.solution_youtube_url || '') || '';
            const clearSolutionVideo = !solutionVideo.trim();
            const clearSolutionPdf = window.confirm('هل تريد حذف ملف حل الـ PDF الحالي؟');
            const payload = new FormData();
            payload.append('title', title.trim());
            payload.append('text_content', textContent.trim());
            payload.append('solution_text', solutionText.trim());
            if (youtube.trim()) payload.append('youtube_url', normalizeUrl(youtube));
            if (solutionVideo.trim()) payload.append('solution_youtube_url', normalizeUrl(solutionVideo));
            if (clearYoutube) payload.append('clear_youtube', '1');
            if (clearPdf) payload.append('clear_pdf', '1');
            if (clearSolutionVideo) payload.append('clear_solution_youtube', '1');
            if (clearSolutionPdf) payload.append('clear_solution_pdf', '1');
            await onAct(`/exercises/${item.id}/update`, payload);
        }
    }

    async function deleteContent(item) {
        if (!window.confirm(`هل تريد حذف ${item.type === 'lesson' ? 'الدرس' : item.type === 'exercise' ? 'التمرين' : 'العنوان'} "${item.title}"؟`)) return;
        if (item.type === 'section') {
            await onAct(`/sections/${item.id}/delete`, {});
        } else if (item.type === 'lesson') {
            await onAct(`/lessons/${item.id}/delete`, {});
        } else {
            await onAct(`/exercises/${item.id}/delete`, {});
        }
    }

    return (
        <section className="surface">
            <div className="section-head">
                <div>
                    <h3>{teacher ? 'بناء المحتوى' : 'دروسي'}</h3>
                    <p>{teacher ? 'أنشئ ورتّب العناوين والدروس والتمارين.' : 'اختر القسم ثم افتح وحدة لمشاهدة المحتوى.'}</p>
                </div>
                {!teacher && (
                    <button className="ghost-button" onClick={() => setShowFavorites((current) => !current)} type="button">
                        <Star size={16} />
                        {showFavorites ? 'إخفاء المفضلة' : 'المفضلة'}
                    </button>
                )}
            </div>

            {!selected && (
                <div className="card-grid">
                    {filteredClasses.map((x, index) => (
                        <article className="class-card" key={x.id}>
                            <div className="class-card-media">
                                <img alt={x.subject} src={getClassCardImage(x.subject, index)} />
                            </div>
                            <span className="badge">{toArEducation(x.education_level)}</span>
                            <h4>{x.subject}</h4>
                            <p>{toArWeekday(x.day)} عند {x.time}</p>
                            <button className="primary-button" onClick={() => onClass(x.id)} type="button">فتح القسم</button>
                        </article>
                    ))}
                </div>
            )}

            {selected && (
                <div className="detail-panel">
                    <div className="section-head compact">
                        <div>
                            <h4>{selected.subject}</h4>
                            <p>{toArWeekday(selected.day)} عند {selected.time}</p>
                        </div>
                        <div className="content-builder-actions">
                            {!selectedUnit && <button className="icon-action-btn icon-back-btn" onClick={() => onClass(selected.id)} title="رجوع" type="button"><ArrowLeft size={16} /><span className="btn-label">رجوع</span></button>}
                            {!selectedUnit && teacher && <button className="icon-action-btn icon-add-btn" onClick={() => setUnitModalOpen(true)} title="إضافة وحدة" type="button"><PlusCircle size={16} /><span className="btn-label">إضافة وحدة</span></button>}
                            {selectedUnit && !selectedSubunit && <button className="icon-action-btn icon-back-btn" onClick={() => setUnitId(null)} title="الوحدات" type="button"><ArrowLeft size={16} /><span className="btn-label">الوحدات</span></button>}
                            {selectedUnit && !selectedSubunit && teacher && <button className="icon-action-btn icon-add-btn" onClick={() => setSubunitModalOpen(true)} title="إضافة وحدة فرعية" type="button"><PlusCircle size={16} /><span className="btn-label">إضافة وحدة فرعية</span></button>}
                            {selectedSubunit && !selectedSection && <button className="icon-action-btn icon-back-btn" onClick={() => setSubunitId(null)} title="الوحدات الفرعية" type="button"><ArrowLeft size={16} /><span className="btn-label">الوحدات الفرعية</span></button>}
                            {selectedSubunit && !selectedSection && teacher && <button className="icon-action-btn icon-add-btn" onClick={() => setContentModal({ type: 'section', subunit: selectedSubunit })} title="إضافة عنوان" type="button"><PlusCircle size={16} /><span className="btn-label">إضافة عنوان</span></button>}
                            {selectedSection && <button className="icon-action-btn icon-back-btn" onClick={() => setSectionId(null)} title="العناوين" type="button"><ArrowLeft size={16} /><span className="btn-label">العناوين</span></button>}
                        </div>
                    </div>

                    {!selectedUnit && (
                        <div className="unit-cards">
                            {units.map((unit, index) => {
                                const contents = unitContents(unit);
                                const lessonsCount = contents.filter((item) => item.type === 'lesson').length;
                                const exercisesCount = contents.filter((item) => item.type === 'exercise').length;
                                const subunitsCount = (unit.subunits || []).length;
                                const openUnit = () => { setUnitId(unit.id); setSubunitId(null); setSectionId(null); };
                                return (
                                    <article
                                        className="lesson-unit-showcase"
                                        key={unit.id}
                                        onClick={openUnit}
                                        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openUnit(); }}
                                        role="button"
                                        tabIndex={0}
                                    >
                                        <div className="lesson-unit-head">
                                            <span className="lesson-unit-chip">وحدة</span>
                                            {teacher && (
                                                <div className="card-actions action-menu-wrap" onClick={(event) => event.stopPropagation()}>
                                                    <button className="icon-action-btn icon-menu-btn" onClick={(event) => { event.stopPropagation(); setOpenUnitActionId((current) => current === unit.id ? null : unit.id); }} title="الإجراءات" type="button"><MoreVertical size={16} /></button>
                                                    {openUnitActionId === unit.id && (
                                                        <div className="mini-action-popover">
                                                            <button className="icon-action-btn icon-edit-btn" onClick={() => editUnit(unit)} title="تعديل" type="button"><Pencil size={15} /><span className="btn-label">تعديل</span></button>
                                                            <button className="icon-action-btn icon-delete-btn" onClick={() => deleteUnit(unit)} title="حذف" type="button"><Trash2 size={15} /><span className="btn-label">حذف</span></button>
                                                            <button className="icon-action-btn icon-up-btn" onClick={() => moveUnit(unit, 'up')} title="رفع" type="button"><ArrowUp size={15} /><span className="btn-label">رفع</span></button>
                                                            <button className="icon-action-btn icon-down-btn" onClick={() => moveUnit(unit, 'down')} title="خفض" type="button"><ArrowDown size={15} /><span className="btn-label">خفض</span></button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <div className="lesson-unit-body">
                                            <h5>{unit.title}</h5>
                                            <p>{selected?.subject}</p>
                                        </div>
                                        <div className="lesson-unit-footer">
                                            <div><strong>{lessonsCount}</strong><span>دروس</span></div>
                                            <div><strong>{exercisesCount}</strong><span>تمارين</span></div>
                                            <div><strong>{subunitsCount}</strong><span>وحدات فرعية</span></div>
                                        </div>
                                    </article>
                                );
                            })}
                            {units.length === 0 && <div className="inline-card"><p>لا توجد وحدات بعد.</p></div>}
                        </div>
                    )}

                    {selectedUnit && !selectedSubunit && (
                        <div className="unit-cards">
                            {subunits.map((subunit) => {
                                const sectionsCount = (subunit.sections || []).length;
                                const openSubunit = () => { setSubunitId(subunit.id); setSectionId(null); };
                                return (
                                    <article
                                        className="subunit-showcase-card"
                                        key={subunit.id}
                                        onClick={openSubunit}
                                        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openSubunit(); }}
                                        role="button"
                                        tabIndex={0}
                                    >
                                        <div className="subunit-showcase-cover">
                                            <div className="subunit-showcase-cover-icon">
                                                <BookOpen size={32} />
                                            </div>
                                            {teacher && (
                                                <div className="action-menu-wrap" onClick={(event) => event.stopPropagation()}>
                                                    <button className="icon-action-btn icon-menu-btn" onClick={(event) => { event.stopPropagation(); setOpenUnitActionId((current) => current === subunit.id ? null : subunit.id); }} title="الإجراءات" type="button"><MoreVertical size={16} /></button>
                                                    {openUnitActionId === subunit.id && (
                                                        <div className="mini-action-popover">
                                                            <button className="icon-action-btn icon-edit-btn" onClick={() => editSubunit(subunit)} title="تعديل" type="button"><Pencil size={15} /><span className="btn-label">تعديل</span></button>
                                                            <button className="icon-action-btn icon-delete-btn" onClick={() => deleteSubunit(subunit)} title="حذف" type="button"><Trash2 size={15} /><span className="btn-label">حذف</span></button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <div className="subunit-showcase-content">
                                            <span className="subunit-showcase-title">{subunit.title}</span>
                                            <div className="subunit-showcase-size">
                                                <span>الوحدة: {selectedUnit.title}</span>
                                            </div>
                                            <ul className="subunit-showcase-list">
                                                <li className="subunit-showcase-item"><button className="subunit-showcase-tag" type="button">العناوين: {sectionsCount}</button></li>
                                            </ul>
                                        </div>
                                        <div className="subunit-showcase-bottom">
                                            <button className="subunit-showcase-open-btn" onClick={(event) => { event.stopPropagation(); openSubunit(); }} type="button">
                                                <span className="subunit-showcase-open-text">فتح</span>
                                                <span className="subunit-showcase-open-icon"><ArrowLeft size={16} /></span>
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                            {subunits.length === 0 && <div className="inline-card"><p>لا توجد وحدات فرعية بعد.</p></div>}
                        </div>
                    )}

                    {selectedSubunit && !selectedSection && (
                        <div className="unit-cards">
                            {sections.map((section, index) => {
                                const openSection = () => setSectionId(section.id);
                                return (
                                    <article
                                        className="section-profile-card"
                                        key={section.id}
                                        onClick={openSection}
                                        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openSection(); }}
                                        role="button"
                                        tabIndex={0}
                                    >
                                        <div className={`section-profile-header tone-${(index % 4) + 1}`}>
                                            <div className="section-profile-header-bar">
                                                <span className="section-profile-msg">عنوان</span>
                                                {teacher && (
                                                    <div className="action-menu-wrap" onClick={(event) => event.stopPropagation()}>
                                                        <button className="icon-action-btn icon-menu-btn" onClick={(event) => { event.stopPropagation(); setOpenUnitActionId((current) => current === section.id ? null : section.id); }} title="الإجراءات" type="button"><MoreVertical size={16} /></button>
                                                        {openUnitActionId === section.id && (
                                                            <div className="mini-action-popover">
                                                                <button className="icon-action-btn icon-edit-btn" onClick={() => editContent({ ...section, type: 'section' })} title="تعديل" type="button"><Pencil size={15} /><span className="btn-label">تعديل</span></button>
                                                                <button className="icon-action-btn icon-delete-btn" onClick={() => deleteContent({ ...section, type: 'section' })} title="حذف" type="button"><Trash2 size={15} /><span className="btn-label">حذف</span></button>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="section-profile-image">{selected?.subject}</div>
                                            <div className="section-profile-slanted-edge" />
                                        </div>
                                        <div className="section-profile-body">
                                            <span className="section-profile-name">{section.title}</span>
                                            <span className="section-profile-subtitle">{selectedSubunit.title}</span>
                                            {section.description && <div className="section-profile-bio">{section.description}</div>}
                                        </div>
                                        <div className="section-profile-footer">
                                            <div className="section-profile-stats">
                                                <div className="section-profile-stat">
                                                    <span className="label">دروس</span>
                                                    <span className="value">{(section.lessons || []).length}</span>
                                                </div>
                                                <div className="section-profile-stat">
                                                    <span className="label">تمارين</span>
                                                    <span className="value">{(section.exercises || []).length}</span>
                                                </div>
                                                <div className="section-profile-stat">
                                                    <span className="label">عناصر</span>
                                                    <span className="value">{unitContents(section).length}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                            {sections.length === 0 && <div className="inline-card"><p>لا توجد عناوين بعد.</p></div>}
                        </div>
                    )}

                    {selectedSection && (
                        <>
                            {teacher && (
                                <div className="content-builder-actions">
                                    <button className="icon-action-btn action-lesson-btn" onClick={() => setContentModal({ type: 'lesson', section: selectedSection })} title="إضافة درس" type="button"><FileText size={16} /><span className="btn-label">إضافة درس</span></button>
                                    <button className="icon-action-btn action-exercise-btn" onClick={() => setContentModal({ type: 'exercise', section: selectedSection })} title="إضافة تمرين" type="button"><BookOpen size={16} /><span className="btn-label">إضافة تمرين</span></button>
                                </div>
                            )}

                            <UnitContentBoard
                                canReorder={teacher && !mobileLayout}
                                items={unitContents(selectedSection)}
                                mobileReorder={teacher && mobileLayout}
                                onDelete={deleteContent}
                                onEdit={editContent}
                                onFavorite={toggleFavorite}
                                onMoveDown={(item) => moveContent(selectedSection, item, 'down')}
                                onMoveUp={(item) => moveContent(selectedSection, item, 'up')}
                                onReorder={(items) => reorderContents(selectedSection, items)}
                                showOnlyFavorites={!teacher && showFavorites}
                            />
                        </>
                    )}
                </div>
            )}

            {!teacher && showFavorites && !selected && (
                <div className="favorites-grid">
                    {favoriteItems.map((item) => (
                        <article className={`content-card ${item.type}`} key={`${item.type}-${item.id}`}>
                            <h5>{item.title}</h5>
                            {item.class_name && <p>{item.class_name}</p>}
                            <div className="card-actions">
                                {item.pdf_path && <a className="inline-button" download href={item.pdf_path} rel="noreferrer" target="_blank">تحميل PDF</a>}
                                {item.youtube_url && <a className="inline-button" href={item.youtube_url} rel="noreferrer" target="_blank"><Youtube size={14} />مشاهدة الفيديو</a>}
                            </div>
                        </article>
                    ))}
                    {favoriteItems.length === 0 && <div className="inline-card"><p>لا توجد عناصر مفضلة بعد.</p></div>}
                </div>
            )}

            {unitModalOpen && <AddUnitModal onAct={onAct} onClose={() => setUnitModalOpen(false)} schoolClass={selected} />}
            {subunitModalOpen && selectedUnit && <AddSubunitModal onAct={onAct} onClose={() => setSubunitModalOpen(false)} unit={selectedUnit} />}
            {contentModal && <AddContentModal modal={contentModal} onAct={onAct} onClose={() => setContentModal(null)} />}
        </section>
    );
}

function UnitContentBoard({ items, canReorder, mobileReorder, onReorder, onFavorite, onEdit, onDelete, onMoveUp, onMoveDown, showOnlyFavorites }) {
    const [ordered, setOrdered] = useState(items);

    useEffect(() => {
        setOrdered(items);
    }, [items]);

    async function onDragEnd(event) {
        if (!canReorder) return;
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        const oldIndex = ordered.findIndex((item) => `${item.type}-${item.id}` === active.id);
        const newIndex = ordered.findIndex((item) => `${item.type}-${item.id}` === over.id);
        if (oldIndex < 0 || newIndex < 0) return;
        const moved = arrayMove(ordered, oldIndex, newIndex);
        setOrdered(moved);
        await onReorder(moved);
    }

    const visible = showOnlyFavorites ? ordered.filter((item) => item.is_favorite) : ordered;

    return (
        <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={visible.map((item) => `${item.type}-${item.id}`)} strategy={verticalListSortingStrategy}>
                <div className="content-list">
                    {visible.map((item) => (
                        <SortableContentCard
                            canReorder={canReorder}
                            item={item}
                            key={`${item.type}-${item.id}`}
                            mobileReorder={mobileReorder}
                            onDelete={() => onDelete(item)}
                            onEdit={() => onEdit(item)}
                            onFavorite={() => onFavorite(item)}
                            onMoveDown={() => onMoveDown(item)}
                            onMoveUp={() => onMoveUp(item)}
                        />
                    ))}
                    {visible.length === 0 && <div className="inline-card"><p>No content matches this filter.</p></div>}
                </div>
            </SortableContext>
        </DndContext>
    );
}

function SortableContentCard({ item, canReorder, mobileReorder, onFavorite, onEdit, onDelete, onMoveUp, onMoveDown }) {
    const id = `${item.type}-${item.id}`;
    const sortable = useSortable({ id, disabled: !canReorder });
    const [menuOpen, setMenuOpen] = useState(false);
    const style = {
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
    };

    if (item.type === 'section') {
        return (
            <article className="content-section" ref={sortable.setNodeRef} style={style}>
                <div className="content-section-title">
                    {canReorder && <button className="drag-handle" {...sortable.attributes} {...sortable.listeners} type="button"><GripVertical size={15} /></button>}
                    <h5>{item.title}</h5>
                </div>
                {item.description && <p>{item.description}</p>}
                {(canReorder || mobileReorder) && (
                    <div className="card-actions action-menu-wrap">
                        <button className="icon-action-btn icon-menu-btn" onClick={() => setMenuOpen((current) => !current)} title="الإجراءات" type="button"><MoreVertical size={16} /></button>
                        {menuOpen && (
                            <div className="mini-action-popover">
                                <button className="icon-action-btn icon-edit-btn" onClick={onEdit} title="تعديل" type="button"><Pencil size={15} /><span className="btn-label">تعديل</span></button>
                                <button className="icon-action-btn icon-delete-btn" onClick={onDelete} title="حذف" type="button"><Trash2 size={15} /><span className="btn-label">حذف</span></button>
                                {mobileReorder && <button className="icon-action-btn icon-up-btn" onClick={onMoveUp} title="رفع" type="button"><ArrowUp size={15} /><span className="btn-label">رفع</span></button>}
                                {mobileReorder && <button className="icon-action-btn icon-down-btn" onClick={onMoveDown} title="خفض" type="button"><ArrowDown size={15} /><span className="btn-label">خفض</span></button>}
                            </div>
                        )}
                    </div>
                )}
            </article>
        );
    }

    return (
        <article className={`content-card ${item.type}`} ref={sortable.setNodeRef} style={style}>
            <div className="content-card-head">
                <div className="content-title-row">
                    {canReorder && <button className="drag-handle" {...sortable.attributes} {...sortable.listeners} type="button"><GripVertical size={15} /></button>}
                    <h5>{item.title}</h5>
                </div>
                <span className={`content-type-badge ${item.type}`}>{item.type === 'lesson' ? 'درس' : item.type === 'exercise' ? 'تمرين' : 'محتوى'}</span>
            </div>
            <div className="card-actions">
                {item.pdf_path
                    ? <a className="icon-action-btn icon-pdf-btn" download href={item.pdf_path} rel="noreferrer" target="_blank" title="نص الدرس/التمرين"><FileText size={14} /><span className="btn-label">نص</span></a>
                    : <button className="icon-action-btn icon-disabled-btn" disabled title="لا يوجد نص أو PDF"><FileText size={14} /><span className="btn-label">نص</span></button>}
                {item.youtube_url
                    ? <a className="icon-action-btn icon-video-btn" href={item.youtube_url} rel="noreferrer" target="_blank" title="فيديو"><PlayCircle size={14} /><span className="btn-label">فيديو</span></a>
                    : <button className="icon-action-btn icon-disabled-btn" disabled title="لا يوجد فيديو"><PlayCircle size={14} /><span className="btn-label">فيديو</span></button>}
                {item.type === 'exercise' && (
                    <>
                        {item.solution_pdf_path
                            ? <a className="icon-action-btn icon-pdf-btn" download href={item.solution_pdf_path} rel="noreferrer" target="_blank" title="ملف الحل"><FileText size={14} /><span className="btn-label">حل</span></a>
                            : <button className="icon-action-btn icon-disabled-btn" disabled title="لا يوجد ملف حل"><FileText size={14} /><span className="btn-label">حل</span></button>}
                        {item.solution_youtube_url
                            ? <a className="icon-action-btn icon-video-btn" href={item.solution_youtube_url} rel="noreferrer" target="_blank" title="فيديو الحل"><PlayCircle size={14} /><span className="btn-label">فيديو الحل</span></a>
                            : <button className="icon-action-btn icon-disabled-btn" disabled title="لا يوجد فيديو حل"><PlayCircle size={14} /><span className="btn-label">فيديو الحل</span></button>}
                    </>
                )}
                {!canReorder && <button className={`icon-action-btn ${item.is_favorite ? 'icon-fav-active' : 'icon-fav-btn'}`} onClick={onFavorite} title="مفضلة" type="button"><Star size={14} /><span className="btn-label">مفضلة</span></button>}
                {(canReorder || mobileReorder) && (
                    <div className="action-menu-wrap">
                        <button className="icon-action-btn icon-menu-btn" onClick={() => setMenuOpen((current) => !current)} title="الإجراءات" type="button"><MoreVertical size={16} /></button>
                        {menuOpen && (
                            <div className="mini-action-popover">
                                <button className="icon-action-btn icon-edit-btn" onClick={onEdit} title="تعديل" type="button"><Pencil size={15} /><span className="btn-label">تعديل</span></button>
                                <button className="icon-action-btn icon-delete-btn" onClick={onDelete} title="حذف" type="button"><Trash2 size={15} /><span className="btn-label">حذف</span></button>
                                {mobileReorder && <button className="icon-action-btn icon-up-btn" onClick={onMoveUp} title="رفع" type="button"><ArrowUp size={15} /><span className="btn-label">رفع</span></button>}
                                {mobileReorder && <button className="icon-action-btn icon-down-btn" onClick={onMoveDown} title="خفض" type="button"><ArrowDown size={15} /><span className="btn-label">خفض</span></button>}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </article>
    );
}

function AddUnitModal({ schoolClass, onAct, onClose }) {
    const [title, setTitle] = useState('');

    async function submit() {
        if (!schoolClass?.id || !title.trim()) return;
        await onAct(`/classes/${schoolClass.id}/units`, { title: title.trim() });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div><h3>إضافة وحدة</h3><p>{schoolClass?.subject}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <input onChange={(event) => setTitle(event.target.value)} placeholder="عنوان الوحدة" value={title} />
                <button className="primary-button" onClick={submit} type="button">حفظ</button>
            </div>
        </div>
    );
}

function AddSubunitModal({ unit, onAct, onClose }) {
    const [title, setTitle] = useState('');

    async function submit() {
        if (!unit?.id || !title.trim()) return;
        await onAct(`/units/${unit.id}/subunits`, { title: title.trim() });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div><h3>إضافة وحدة فرعية</h3><p>{unit?.title}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <input onChange={(event) => setTitle(event.target.value)} placeholder="عنوان الوحدة الفرعية" value={title} />
                <button className="primary-button" onClick={submit} type="button">حفظ</button>
            </div>
        </div>
    );
}

function AddContentModal({ modal, onAct, onClose }) {
    const [form, setForm] = useState({ title: '', description: '', text_content: '', youtube_url: '', pdf_file: null, solution_text: '', solution_youtube_url: '', solution_pdf_file: null });

    function normalizeUrl(value) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
        return `https://${raw}`;
    }

    async function submit() {
        if (modal.type === 'section' && !form.title.trim()) return;
        const type = modal.type;
        const fallbackTitle = type === 'lesson' ? 'New lesson' : type === 'exercise' ? 'New exercise' : 'New title';
        const safeTitle = form.title.trim() || fallbackTitle;
        const safeText = form.text_content || '';
        const url = type === 'section'
            ? `/subunits/${modal.subunit.id}/sections`
            : type === 'lesson'
                ? `/sections/${modal.section.id}/lessons`
                : `/sections/${modal.section.id}/exercises`;
        const payload = type === 'section'
            ? { title: form.title.trim(), description: form.description || null }
            : (() => {
                const data = new FormData();
                data.append('title', safeTitle);
                data.append('text_content', safeText);
                data.append('description', safeText);
                const youtubeUrl = normalizeUrl(form.youtube_url);
                if (youtubeUrl) data.append('youtube_url', youtubeUrl);
                if (form.pdf_file) data.append('pdf_file', form.pdf_file);
                if (type === 'exercise') {
                    data.append('solution_text', form.solution_text || '');
                    const solutionUrl = normalizeUrl(form.solution_youtube_url);
                    if (solutionUrl) data.append('solution_youtube_url', solutionUrl);
                    if (form.solution_pdf_file) data.append('solution_pdf_file', form.solution_pdf_file);
                }
                return data;
            })();
        const ok = await onAct(url, payload);
        if (ok !== false) onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div><h3>{modal.type === 'section' ? 'إضافة عنوان' : modal.type === 'lesson' ? 'إضافة درس' : 'إضافة تمرين'}</h3><p>{modal.section?.title || modal.subunit?.title}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <input onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder={modal.type === 'section' ? 'عنوان' : 'العنوان'} value={form.title} />
                    {modal.type === 'section' && <input onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="وصف" value={form.description} />}
                    {modal.type !== 'section' && (
                        <>
                            <input onChange={(event) => setForm((current) => ({ ...current, text_content: event.target.value }))} placeholder={modal.type === 'lesson' ? 'نص الدرس (اختياري)' : 'نص التمرين (اختياري)'} value={form.text_content} />
                            <input accept="application/pdf" onChange={(event) => setForm((current) => ({ ...current, pdf_file: event.target.files?.[0] || null }))} type="file" />
                            <input onChange={(event) => setForm((current) => ({ ...current, youtube_url: event.target.value }))} placeholder="رابط فيديو (اختياري)" value={form.youtube_url} />
                            {modal.type === 'exercise' && (
                                <>
                                    <input onChange={(event) => setForm((current) => ({ ...current, solution_text: event.target.value }))} placeholder="حل التمرين نص (اختياري)" value={form.solution_text} />
                                    <input accept="application/pdf" onChange={(event) => setForm((current) => ({ ...current, solution_pdf_file: event.target.files?.[0] || null }))} type="file" />
                                    <input onChange={(event) => setForm((current) => ({ ...current, solution_youtube_url: event.target.value }))} placeholder="رابط فيديو الحل (اختياري)" value={form.solution_youtube_url} />
                                </>
                            )}
                        </>
                    )}
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ</button>
            </div>
        </div>
    );
}

function StudentAddPaymentModal({ schoolClass, modal, onAct, onClose }) {
    const [form, setForm] = useState({
        amount: Number(modal.pendingAmount || 0),
        paid_at: new Date().toISOString().slice(0, 10),
        notes: '',
        status: 'paid',
    });

    async function submit() {
        await onAct(`/classes/${schoolClass.id}/payments`, {
            student_id: modal.enrollment.student_id,
            payment_type: 'student_fee',
            payment_method: 'cash',
            amount: Number(form.amount || 0),
            paid_at: form.paid_at,
            status: form.status,
            notes: form.notes || null,
        });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div>
                        <h3>إضافة دفع</h3>
                        <p>{modal.enrollment.student?.first_name} {modal.enrollment.student?.last_name}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <input min="0" placeholder="المبلغ" type="number" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
                    <input type="date" value={form.paid_at} onChange={(event) => setForm((current) => ({ ...current, paid_at: event.target.value }))} />
                    <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="pending">متبقي</option>
                    </select>
                    <input placeholder="ملاحظات (اختياري)" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ الدفع</button>
            </div>
        </div>
    );
}

function StudentPaymentDetailModal({ schoolClass, modal, onAct, onClose }) {
    const studentPayments = (schoolClass.payments || [])
        .filter((item) => item.payment_type === 'student_fee' && item.student_id === modal.enrollment.student_id)
        .sort((a, b) => (a.id > b.id ? -1 : 1));
    const [editPayment, setEditPayment] = useState(null);

    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>تفاصيل الدفعات</h3>
                        <p>{modal.enrollment.student?.first_name} {modal.enrollment.student?.last_name}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>الرقم</th>
                                <th>التاريخ</th>
                                <th>المبلغ</th>
                                <th>الحالة</th>
                                <th>ملاحظات</th>
                                <th>الإجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {studentPayments.map((payment) => (
                                <tr key={payment.id}>
                                    <td>{payment.id}</td>
                                    <td>{String(payment.paid_at || '').slice(0, 10)}</td>
                                    <td>{eur(payment.amount)}</td>
                                    <td>{toArStatus(payment.status)}</td>
                                    <td>{payment.notes || '-'}</td>
                                    <td><button className="inline-button" onClick={() => setEditPayment(payment)} type="button">تعديل المبلغ</button></td>
                                </tr>
                            ))}
                            {studentPayments.length === 0 && (
                                <tr><td colSpan="6">لا توجد دفعات لهذا الطالب.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {editPayment && <StudentPaymentEditModal onAct={onAct} onClose={() => setEditPayment(null)} payment={editPayment} schoolClass={schoolClass} />}
            </div>
        </div>
    );
}

function StudentPaymentEditModal({ schoolClass, payment, onAct, onClose }) {
    const [form, setForm] = useState({
        amount: Number(payment.amount || 0),
        paid_at: String(payment.paid_at || '').slice(0, 10),
        notes: payment.notes || '',
        status: payment.status || 'paid',
    });

    async function submit() {
        await onAct(`/classes/${schoolClass.id}/payments/${payment.id}`, {
            amount: Number(form.amount || 0),
            paid_at: form.paid_at,
            notes: form.notes || null,
            status: form.status,
        });
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div>
                        <h3>تعديل مبلغ الدفع</h3>
                        <p>دفعة رقم #{payment.id}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <input min="0" placeholder="المبلغ" type="number" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
                    <input type="date" value={form.paid_at} onChange={(event) => setForm((current) => ({ ...current, paid_at: event.target.value }))} />
                    <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="pending">متبقي</option>
                    </select>
                    <input placeholder="ملاحظات (اختياري)" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ التعديلات</button>
            </div>
        </div>
    );
}

function TeacherFinancialsModal({ data, onAct, onClose, onReload }) {
    const [addPaymentClass, setAddPaymentClass] = useState(null);
    const [historyClass, setHistoryClass] = useState(null);

    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>تفاصيل الأستاذ</h3>
                        <p>{data.teacher.name} - {toArEducation(data.teacher.education_level)}</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>

                <div className="stats-grid">
                    <article className="stat-card"><span>الأقسام</span><strong>{data.summary.classes}</strong></article>
                    <article className="stat-card"><span>المستحق</span><strong>{eur(data.summary.due)}</strong></article>
                    <article className="stat-card"><span>المدفوع</span><strong>{eur(data.summary.paid)}</strong></article>
                    <article className="stat-card"><span>المتبقي</span><strong>{eur(data.summary.remaining)}</strong></article>
                </div>

                {data._loading && <div className="inline-card">جاري تحميل التفاصيل...</div>}
                {data._error && <div className="error-banner">{data._error}</div>}

                {!data._loading && !data._error && <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>القسم</th>
                                <th>الطور / السنة</th>
                                <th>الجدول</th>
                                <th>المستحق</th>
                                <th>المدفوع</th>
                                <th>المتبقي</th>
                                <th>الإجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.classes || []).map((row) => (
                                <tr key={row.id}>
                                    <td>{row.subject}</td>
                                    <td>{toArEducation(row.education_level)} / {row.academic_year}</td>
                                    <td>{toArWeekday(row.day)} {row.time}</td>
                                    <td>{eur(row.due)}</td>
                                    <td>{eur(row.paid)}</td>
                                    <td>{eur(row.remaining)}</td>
                                    <td>
                                        <button className="inline-button" onClick={() => setAddPaymentClass(row)} type="button">إضافة دفع</button>
                                        <button className="inline-button" onClick={() => setHistoryClass(row)} type="button">تفاصيل</button>
                                    </td>
                                </tr>
                            ))}
                            {(data.classes || []).length === 0 && (
                                <tr><td colSpan="7">لا توجد أقسام لهذا الأستاذ.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>}
                {addPaymentClass && <TeacherClassPaymentModal onAct={onAct} onClose={() => setAddPaymentClass(null)} onSaved={onReload} row={addPaymentClass} teacherId={data.teacher.id} />}
                {historyClass && <TeacherClassPaymentHistoryModal onAct={onAct} onClose={() => setHistoryClass(null)} onSaved={onReload} row={historyClass} teacherId={data.teacher.id} />}
            </div>
        </div>
    );
}

function TeacherClassPaymentModal({ teacherId, row, onAct, onClose, onSaved }) {
    const [form, setForm] = useState({
        amount: Number(row.remaining || 0),
        paid_at: new Date().toISOString().slice(0, 10),
        status: 'paid',
        notes: '',
    });

    async function submit() {
        await onAct(`/teachers/${teacherId}/classes/${row.id}/payouts`, {
            amount: Number(form.amount || 0),
            paid_at: form.paid_at,
            status: form.status,
            notes: form.notes || null,
        });
        await onSaved();
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div><h3>إضافة دفع</h3><p>{row.subject}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <input min="0" placeholder="المبلغ" type="number" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
                    <input type="date" value={form.paid_at} onChange={(event) => setForm((current) => ({ ...current, paid_at: event.target.value }))} />
                    <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="pending">متبقي</option>
                    </select>
                    <input placeholder="ملاحظات (اختياري)" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ الدفع</button>
            </div>
        </div>
    );
}

function TeacherClassPaymentHistoryModal({ teacherId, row, onAct, onClose, onSaved }) {
    const [editPayment, setEditPayment] = useState(null);
    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div><h3>تفاصيل الدفعات</h3><p>{row.subject}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>الرقم</th>
                                <th>التاريخ</th>
                                <th>المبلغ</th>
                                <th>الحالة</th>
                                <th>ملاحظات</th>
                                <th>الإجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(row.payouts || []).map((payment) => (
                                <tr key={payment.id}>
                                    <td>{payment.id}</td>
                                    <td>{payment.paid_at}</td>
                                    <td>{eur(payment.amount)}</td>
                                    <td>{toArStatus(payment.status)}</td>
                                    <td>{payment.notes || '-'}</td>
                                    <td><button className="inline-button" onClick={() => setEditPayment(payment)} type="button">تعديل المبلغ</button></td>
                                </tr>
                            ))}
                            {(row.payouts || []).length === 0 && (
                                <tr><td colSpan="6">لا يوجد سجل دفعات لهذا القسم.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {editPayment && <TeacherClassPaymentEditModal onAct={onAct} onClose={() => setEditPayment(null)} onSaved={onSaved} payment={editPayment} teacherId={teacherId} />}
            </div>
        </div>
    );
}

function TeacherClassPaymentEditModal({ teacherId, payment, onAct, onClose, onSaved }) {
    const [form, setForm] = useState({
        amount: Number(payment.amount || 0),
        paid_at: String(payment.paid_at || '').slice(0, 10),
        status: payment.status || 'paid',
        notes: payment.notes || '',
    });

    async function submit() {
        await onAct(`/teachers/${teacherId}/payouts/${payment.id}`, {
            amount: Number(form.amount || 0),
            paid_at: form.paid_at,
            status: form.status,
            notes: form.notes || null,
        });
        await onSaved();
        onClose();
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel pricing-modal">
                <div className="section-head compact">
                    <div><h3>تعديل المبلغ</h3><p>دفعة رقم #{payment.id}</p></div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="form-grid">
                    <input min="0" placeholder="المبلغ" type="number" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
                    <input type="date" value={form.paid_at} onChange={(event) => setForm((current) => ({ ...current, paid_at: event.target.value }))} />
                    <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                        <option value="paid">مدفوع</option>
                        <option value="pending">متبقي</option>
                    </select>
                    <input placeholder="ملاحظات (اختياري)" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
                </div>
                <button className="primary-button" onClick={submit} type="button">حفظ التعديلات</button>
            </div>
        </div>
    );
}

function Table({ title, entityTitle, resource, cols, items, row, onEdit, onDel, extraAction, canExtraAction, extraActionLabel = 'إجراء', secondaryAction, secondaryActionLabel = 'تفاصيل', meta, paging, onPageChange }) {
    const displayTitle = entityTitle || title;
    const currentPage = Number(meta?.current_page || paging?.page || 1);
    const lastPage = Number(meta?.last_page || 1);
    const perPageValue = paging?.perPage || String(meta?.per_page || '10');
    const totalRows = Number(meta?.total || items.length || 0);
    return (
        <section className="surface">
            <div className="section-head">
                <div>
                    <h3>{title}</h3>
                    <p>جداول قابلة للتعديل مع نماذج مرنة.</p>
                </div>
                <button className="primary-button action-icon-btn" title="إضافة" aria-label="إضافة" onClick={() => onEdit({ resource, title: displayTitle, data: null })} type="button"><PlusCircle size={18} /></button>
            </div>
            <div className="table-wrap">
                <table className="crud-table">
                    <thead>
                        <tr>
                            {cols.map((col) => <th key={col}>{col}</th>)}
                            <th>الإجراءات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item) => {
                            const cells = row(item);
                            return (
                                <tr key={item.id}>
                                    {cells.map((cell, index) => <td data-label={cols[index] || ''} key={index}>{cell}</td>)}
                                    <td data-label="الإجراءات">
                                        <div className="action-icon-row">
                                            {extraAction && (
                                                <button className="action-icon-btn" disabled={canExtraAction ? !canExtraAction(item) : false} title={extraActionLabel} aria-label={extraActionLabel} onClick={() => extraAction(item)} type="button">
                                                    <UserPlus size={16} />
                                                </button>
                                            )}
                                            {secondaryAction && (
                                                <button className="action-icon-btn" title={secondaryActionLabel} aria-label={secondaryActionLabel} onClick={() => secondaryAction(item)} type="button">
                                                    <FileText size={16} />
                                                </button>
                                            )}
                                            <button className="action-icon-btn" title="تعديل" aria-label="تعديل" onClick={() => onEdit({ resource, title: displayTitle, data: item })} type="button"><Pencil size={16} /></button>
                                            <button className="action-icon-btn danger" title="حذف" aria-label="حذف" onClick={() => onDel(resource, item.id)} type="button"><Trash2 size={16} /></button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {onPageChange && (
                <div className="table-pagination">
                    <div className="table-pagination-controls">
                        <button className="ghost-button" disabled={currentPage <= 1} onClick={() => onPageChange(Math.max(currentPage - 1, 1), perPageValue)} type="button">السابق</button>
                        <select
                            value={perPageValue}
                            onChange={(event) => onPageChange(1, event.target.value)}
                        >
                            <option value="10">10</option>
                            <option value="20">20</option>
                            <option value="50">50</option>
                            <option value="100">100</option>
                            <option value="all">الكل</option>
                        </select>
                        <button className="ghost-button" disabled={perPageValue === 'all' || currentPage >= lastPage} onClick={() => onPageChange(Math.min(currentPage + 1, lastPage), perPageValue)} type="button">التالي</button>
                    </div>
                    <div className="table-pagination-meta">الصفحة {currentPage} من {perPageValue === 'all' ? 1 : lastPage} - الإجمالي {totalRows}</div>
                </div>
            )}
        </section>
    );
}

function EntityModal({ busy, classrooms, entity, teachers, onClose, onSave }) {
    const [form, setForm] = useState(() => start(entity));
    const years = academicYearsByLevel[form.education_level] || [];
    return (
        <div className="modal-backdrop">
            <div className="modal-panel">
                <div className="section-head compact">
                    <div>
                        <h3>{entity.data ? `تعديل ${entity.title}` : `إضافة ${entity.title}`}</h3>
                        <p>الحسابات الجديدة تحصل على كلمة مرور مؤقتة تظهر مرة واحدة.</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>

                <div className="form-grid">
                    {(entity.resource === 'students' || entity.resource === 'teachers') && (
                        <>
                            <input placeholder="الاسم" value={form.first_name} onChange={(event) => setForm({ ...form, first_name: event.target.value })} />
                            <input placeholder="اللقب" value={form.last_name} onChange={(event) => setForm({ ...form, last_name: event.target.value })} />
                            <input type="date" value={form.birth_date} onChange={(event) => setForm({ ...form, birth_date: event.target.value })} />
                            <select value={form.education_level} onChange={(event) => setForm({ ...form, education_level: event.target.value })}>
                                <option value="">الطور</option>
                                {educationLevels.map((item) => <option key={item} value={item}>{toArEducation(item)}</option>)}
                            </select>
                            {entity.resource === 'teachers' && (
                                <input placeholder="اسم المادة" value={form.subject || ''} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
                            )}
                            {entity.resource === 'students' && (
                                <select value={form.academic_year} onChange={(event) => setForm({ ...form, academic_year: event.target.value })}>
                                    <option value="">السنة</option>
                                    {years.map((item) => <option key={item} value={item}>{item}</option>)}
                                </select>
                            )}
                            <input placeholder="الهاتف" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                            <input placeholder="العنوان" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
                            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                                {statuses.map((item) => <option key={item} value={item}>{toArStatus(item)}</option>)}
                            </select>
                        </>
                    )}

                    {entity.resource === 'classrooms' && (
                        <>
                            <input placeholder="اسم القاعة" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                            <input placeholder="السعة" type="number" value={form.capacity} onChange={(event) => setForm({ ...form, capacity: event.target.value })} />
                            <input placeholder="الطابق" type="number" value={form.floor} onChange={(event) => setForm({ ...form, floor: event.target.value })} />
                            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                                {statuses.map((item) => <option key={item} value={item}>{toArStatus(item)}</option>)}
                            </select>
                        </>
                    )}

                    {entity.resource === 'classes' && (
                        <>
                            <select value={form.teacher_id} onChange={(event) => setForm({ ...form, teacher_id: event.target.value })}>
                                <option value="">الأستاذ</option>
                                {teachers.map((item) => <option key={item.id} value={item.id}>{item.first_name} {item.last_name}</option>)}
                            </select>
                            <input placeholder="اسم القسم" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
                            <select value={form.education_level} onChange={(event) => setForm({ ...form, education_level: event.target.value })}>
                                <option value="">الطور</option>
                                {educationLevels.map((item) => <option key={item} value={item}>{toArEducation(item)}</option>)}
                            </select>
                            <select value={form.academic_year} onChange={(event) => setForm({ ...form, academic_year: event.target.value })}>
                                <option value="">السنة</option>
                                {(academicYearsByLevel[form.education_level] || []).map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                            <select value={form.classroom_id} onChange={(event) => setForm({ ...form, classroom_id: event.target.value })}>
                                <option value="">القاعة</option>
                                {classrooms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                            </select>
                            <select value={form.day} onChange={(event) => setForm({ ...form, day: event.target.value })}>
                                <option value="">اليوم</option>
                                {weekdays.map((item) => <option key={item} value={item}>{toArWeekday(item)}</option>)}
                            </select>
                            <input placeholder="الوقت (HH:MM)" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} />
                            <input placeholder="حصص في الأسبوع" type="number" value={form.sessions_per_week} onChange={(event) => setForm({ ...form, sessions_per_week: event.target.value })} />
                            <select value={form.payment_method} onChange={(event) => setForm({ ...form, payment_method: event.target.value, teacher_session_rate: 0, teacher_monthly_rate: 0, teacher_student_rate: 0 })}>
                                {paymentMethods.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                            </select>
                            {form.payment_method === 'payment_per_session' && (
                                <input placeholder="مبلغ الحصة" type="number" value={form.teacher_session_rate} onChange={(event) => setForm({ ...form, teacher_session_rate: event.target.value, teacher_monthly_rate: 0, teacher_student_rate: 0 })} />
                            )}
                            {form.payment_method === 'payment_per_month' && (
                                <input placeholder="المبلغ الشهري" type="number" value={form.teacher_monthly_rate} onChange={(event) => setForm({ ...form, teacher_monthly_rate: event.target.value, teacher_session_rate: 0, teacher_student_rate: 0 })} />
                            )}
                            {form.payment_method === 'payment_per_student_present' && (
                                <input placeholder="مبلغ الطالب الحاضر" type="number" value={form.teacher_student_rate} onChange={(event) => setForm({ ...form, teacher_student_rate: event.target.value, teacher_session_rate: 0, teacher_monthly_rate: 0 })} />
                            )}
                            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                                {statuses.map((item) => <option key={item} value={item}>{toArStatus(item)}</option>)}
                            </select>
                        </>
                    )}
                </div>

                <button className="primary-button" disabled={busy} onClick={() => onSave(entity.resource, norm(entity.resource, form), entity.data?.id)} type="button">
                    {busy ? 'جاري الحفظ...' : 'حفظ'}
                </button>
            </div>
        </div>
    );
}

function AccountCredentialsModal({ account, onClose }) {
    return (
        <div className="modal-backdrop">
            <div className="modal-panel creds-modal">
                <div className="section-head compact">
                    <div>
                        <h3>تم إنشاء حساب {account.type}</h3>
                        <p>انسخ بيانات الدخول الآن، كلمة المرور تظهر مرة واحدة.</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <div className="credentials-grid">
                    <div><span>البريد الإلكتروني</span><strong>{account.email}</strong></div>
                    <div><span>كلمة المرور المؤقتة</span><strong>{account.password}</strong></div>
                </div>
            </div>
        </div>
    );
}

function PasswordModal({ onClose, onError }) {
    const [form, setForm] = useState({ current_password: '', new_password: '', new_password_confirmation: '' });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState('');

    async function submit(event) {
        event.preventDefault();
        setBusy(true);
        setDone('');
        onError('');
        try {
            await api.post('/change-password', form);
            setDone('تم تحديث كلمة المرور بنجاح.');
            setForm({ current_password: '', new_password: '', new_password_confirmation: '' });
        } catch (error) {
            if (error?.response?.status === 422) {
                const serverErrors = error?.response?.data?.errors || {};
                const firstError = Object.values(serverErrors)?.[0]?.[0];
                onError(firstError || 'فشل تحديث كلمة المرور.');
            } else {
                onError('فشل تحديث كلمة المرور.');
            }
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-panel password-modal">
                <div className="section-head compact">
                    <div>
                        <h3>تغيير كلمة المرور</h3>
                        <p>استخدم 8 أحرف على الأقل.</p>
                    </div>
                    <button className="ghost-button" onClick={onClose} type="button">إغلاق</button>
                </div>
                <form className="form-grid" onSubmit={submit}>
                    <input placeholder="كلمة المرور الحالية" type="password" value={form.current_password} onChange={(event) => setForm((current) => ({ ...current, current_password: event.target.value }))} />
                    <input placeholder="كلمة المرور الجديدة" type="password" value={form.new_password} onChange={(event) => setForm((current) => ({ ...current, new_password: event.target.value }))} />
                    <input placeholder="تأكيد كلمة المرور الجديدة" type="password" value={form.new_password_confirmation} onChange={(event) => setForm((current) => ({ ...current, new_password_confirmation: event.target.value }))} />
                    <button className="primary-button" disabled={busy} type="submit">{busy ? 'جاري الحفظ...' : 'تحديث كلمة المرور'}</button>
                </form>
                {done && <div className="success-banner">{done}</div>}
            </div>
        </div>
    );
}

function TodayScheduleList({ title, subtitle, entries, emptyText }) {
    return (
        <section className="surface today-schedule-surface">
            <div className="section-head compact">
                <div>
                    <h3>{title}</h3>
                    <p>{subtitle}</p>
                </div>
            </div>
            <div className="today-schedule-grid">
                {(entries || []).map((entry, index) => {
                    const Icon = entry.icon || Briefcase;
                    const serial = String(index + 1).padStart(2, '0');
                    return (
                        <article className="today-class-card" key={entry.id}>
                            <div className="today-class-card-content">
                                <div className="today-class-card-top">
                                    <span className="today-class-card-title">{serial}.</span>
                                    <p>{entry.title}</p>
                                </div>
                                <div className="today-class-card-bottom">
                                    <div className="today-class-meta">
                                        <p>{entry.subtitle}</p>
                                        <small>{entry.meta}</small>
                                    </div>
                                    <MoreVertical size={22} />
                                </div>
                            </div>
                            <div className="today-class-card-image">
                                <Icon size={42} />
                            </div>
                        </article>
                    );
                })}
                {(!entries || entries.length === 0) && <div className="inline-card">{emptyText}</div>}
            </div>
        </section>
    );
}

function TimeCloudCard() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const day = now.toLocaleDateString('ar-DZ', { weekday: 'long' });
    const dayNumber = now.toLocaleDateString('fr-FR');
    const hour = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    return (
        <div className="card-time-cloud">
            <div className="card-time-cloud-front" />
            <div className="card-time-cloud-back">
                <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M39.1,-11.5C46.9,11.5,47,38.1,34.9,46.6C22.8,55.1,-1.6,45.4,-16.5,32.3C-31.3,19.2,-36.8,2.8,-32.4,-15.3C-28.1,-33.4,-14.1,-53,0.8,-53.3C15.6,-53.5,31.2,-34.4,39.1,-11.5Z"
                        fill="#ed782a"
                        transform="translate(100 100)"
                    />
                </svg>
                <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M39.1,-11.5C46.9,11.5,47,38.1,34.9,46.6C22.8,55.1,-1.6,45.4,-16.5,32.3C-31.3,19.2,-36.8,2.8,-32.4,-15.3C-28.1,-33.4,-14.1,-53,0.8,-53.3C15.6,-53.5,31.2,-34.4,39.1,-11.5Z"
                        fill="#ed782a"
                        transform="translate(100 100)"
                    />
                </svg>
            </div>
            <p className="card-time-cloud-day">{day}</p>
            <p className="card-time-cloud-day-number">{dayNumber}</p>
            <p className="card-time-cloud-hour">{hour}</p>
            <div className="card-time-cloud-icon">
                <Sun size={24} />
            </div>
        </div>
    );
}

function Charts({ charts }) { return <div className="chart-grid"><Chart title="الرسوم المدفوعة والمتبقية"><PieBox data={charts?.feesStatus || []} /></Chart><Chart title="الحضور والغياب"><PieBox data={charts?.attendance || []} /></Chart><Chart title="نشاط الطلاب"><PieBox data={charts?.studentsStatus || []} /></Chart><Chart title="التسجيلات الجديدة"><BarBox data={charts?.registrations || []} bars={[['value', '#ff6b35']]} /></Chart><Chart title="مقارنة الحضور"><BarBox data={charts?.attendanceComparison || []} bars={[['attendance', '#0f766e'], ['absence', '#dc2626']]} /></Chart><Chart title="مقارنة الرسوم"><BarBox data={charts?.feesComparison || []} bars={[['paid', '#1d4ed8'], ['unpaid', '#ca8a04']]} /></Chart></div>; }
function Chart({ title, children }) { return <section className="surface"><div className="section-head compact"><div><h3>{title}</h3></div></div><div className="chart-box">{children}</div></section>; }
function PieBox({ data }) { return <ResponsiveContainer height={260} width="100%"><PieChart><Pie data={data} dataKey="value" innerRadius={54} outerRadius={90}>{data.map((item, index) => <Cell fill={colors[index % colors.length]} key={index} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer>; }
function BarBox({ data, bars }) { return <ResponsiveContainer height={260} width="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" /><YAxis /><Tooltip /><Legend />{bars.map(([key, color]) => <Bar dataKey={key} fill={color} key={key} radius={[8, 8, 0, 0]} />)}</BarChart></ResponsiveContainer>; }
function Stats({ items }) {
    const normalized = (items || []).map((item, index) => {
        if (Array.isArray(item)) {
            return {
                label: item[0],
                value: item[1] ?? 0,
                trend: '',
                trendNote: '',
                positive: true,
                icon: null,
                tone: ['tone-money', 'tone-users', 'tone-clients', 'tone-sales'][index % 4],
            };
        }
        return item;
    });

    return (
        <div className="stats-grid designer-stats">
            {normalized.map((item) => {
                const Icon = item.icon;
                return (
                    <article className="stat-card stat-modern" key={item.label}>
                        <div className="stat-main">
                            <span>{item.label}</span>
                            <strong>{item.value ?? 0}</strong>
                            {(item.trend || item.trendNote) ? <p><b className={item.positive ? 'good' : 'bad'}>{item.trend}</b> {item.trendNote}</p> : null}
                        </div>
                        {Icon ? <div className={`stat-icon ${item.tone || ''}`}><Icon size={16} /></div> : null}
                    </article>
                );
            })}
        </div>
    );
}
function Card({ title, children }) { return <div className="inline-card"><h4>{title}</h4>{children}</div>; }
function Pill({ value }) { return <span className={`status-pill ${value}`}>{toArStatus(value)}</span>; }
function start(entity) {
    if (entity.resource === 'students') return entity.data || { first_name: '', last_name: '', birth_date: '', education_level: 'Primary', academic_year: '1', phone: '', address: '', status: 'active' };
    if (entity.resource === 'teachers') return entity.data || { first_name: '', last_name: '', birth_date: '', education_level: 'Primary', subject: '', phone: '', address: '', status: 'active' };
    if (entity.resource === 'classrooms') return entity.data || { name: '', capacity: 20, floor: 1, status: 'active' };
    return entity.data || { teacher_id: '', subject: '', education_level: 'Primary', academic_year: '1', classroom_id: '', day: 'Monday', time: '17:00', sessions_per_week: 2, payment_method: 'payment_per_session', teacher_session_rate: 0, teacher_monthly_rate: 0, teacher_student_rate: 0, status: 'active' };
}
function norm(resource, form) {
    if (resource === 'classrooms') return { ...form, capacity: Number(form.capacity), floor: Number(form.floor) };
    if (resource === 'classes') {
        const base = {
            ...form,
            teacher_id: Number(form.teacher_id),
            classroom_id: Number(form.classroom_id),
            sessions_per_week: Number(form.sessions_per_week),
            teacher_session_rate: 0,
            teacher_monthly_rate: 0,
            teacher_student_rate: 0,
        };
        if (form.payment_method === 'payment_per_session') base.teacher_session_rate = Number(form.teacher_session_rate || 0);
        if (form.payment_method === 'payment_per_month') base.teacher_monthly_rate = Number(form.teacher_monthly_rate || 0);
        if (form.payment_method === 'payment_per_student_present') base.teacher_student_rate = Number(form.teacher_student_rate || 0);
        return base;
    }
    return form;
}
function unitContents(unit) {
    if (Array.isArray(unit?.contents) && unit.contents.length) return [...unit.contents].sort((a, b) => Number(a.position || 0) - Number(b.position || 0));
    const sections = (unit?.sections || []).map((item) => ({ ...item, type: 'section' }));
    const lessons = (unit?.lessons || []).map((item) => ({ ...item, type: 'lesson' }));
    const exercises = (unit?.exercises || []).map((item) => ({ ...item, type: 'exercise' }));
    return [...sections, ...lessons, ...exercises].sort((a, b) => Number(a.position || 0) - Number(b.position || 0));
}
function getClassCardImage(subject, index = 0) {
    const sources = [
        'https://images.unsplash.com/photo-1513258496099-48168024aec0?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1460518451285-97b6aa326961?auto=format&fit=crop&w=1200&q=80',
    ];
    const seed = String(subject || '').length + Number(index || 0);
    return sources[seed % sources.length];
}
function moveUp(items, id) { const ids = items.map((item) => item.id); const index = ids.indexOf(id); if (index <= 0) return ids; const next = [...ids]; [next[index], next[index - 1]] = [next[index - 1], next[index]]; return next; }
function eur(value) { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(value || 0)); }
function dateOnly(value) { return String(value || '').slice(0, 10); }
function toArEducation(value) {
    return ({
        Primary: 'ابتدائي',
        Middle: 'متوسط',
        Secondary: 'ثانوي',
    })[value] || value;
}
function toArWeekday(value) {
    return ({
        Monday: 'الإثنين',
        Tuesday: 'الثلاثاء',
        Wednesday: 'الأربعاء',
        Thursday: 'الخميس',
        Friday: 'الجمعة',
        Saturday: 'السبت',
        Sunday: 'الأحد',
    })[value] || value;
}
function toArStatus(value) {
    return ({
        active: 'نشط',
        inactive: 'غير نشط',
        paid: 'مدفوع',
        unpaid: 'غير مدفوع',
        pending: 'قيد الانتظار',
        absent: 'غائب',
        attended: 'حاضر',
        present: 'حاضر',
    })[value] || value;
}

function getTodayWeekdayKey() {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[new Date().getDay()] || 'Monday';
}
