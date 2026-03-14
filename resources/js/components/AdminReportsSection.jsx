import React, { useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, ShoppingCart, UserRoundCheck, UsersRound, Wallet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../lib/api';
import { academicYearsByLevel, educationLevelLabelsAr, educationLevels } from '../lib/constants';

const pieColors = ['#7a63f1', '#f25f7f', '#3ecf8e', '#f9b24e'];

const baseFilters = {
    audience: 'all',
    education_level: 'all',
    academic_year: 'all',
    student_status: 'all',
    period_mode: 'season',
    date_from: '',
    date_to: '',
    class_id: 'all',
    class_status: 'all',
    search: '',
};

export default function AdminReportsSection({ classes }) {
    const [filters, setFilters] = useState(baseFilters);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [payload, setPayload] = useState(null);
    const [details, setDetails] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [tableRows, setTableRows] = useState([]);
    const [tableMeta, setTableMeta] = useState(null);
    const [tablePage, setTablePage] = useState(1);
    const [tablePerPage, setTablePerPage] = useState('10');

    const yearOptions = useMemo(() => {
        if (filters.education_level === 'all') return [];
        return academicYearsByLevel[filters.education_level] || [];
    }, [filters.education_level]);

    const summaryCards = useMemo(() => {
        const studentSummary = {
            students: payload?.summary?.students ?? 0,
            totalFees: payload?.summary?.total_fees ?? 0,
            paidFees: payload?.summary?.paid_fees ?? 0,
            remainingFees: payload?.summary?.remaining_fees ?? 0,
        };
        const teacherRows = payload?.teachers ?? [];
        const teacherSummary = {
            teachers: teacherRows.length,
            due: teacherRows.reduce((sum, row) => sum + Number(row.teacher_due || 0), 0),
            paid: teacherRows.reduce((sum, row) => sum + Number(row.teacher_paid || 0), 0),
            remaining: teacherRows.reduce((sum, row) => sum + Number(row.teacher_remaining || 0), 0),
        };

        if (filters.audience === 'students') {
            return [
                ['الطلاب', studentSummary.students, false],
                ['إجمالي الرسوم', eur(studentSummary.totalFees), false],
                ['المدفوع', eur(studentSummary.paidFees), false],
                ['المتبقي', eur(studentSummary.remainingFees), false],
            ];
        }

        if (filters.audience === 'teachers') {
            return [
                ['الأساتذة', teacherSummary.teachers, false],
                ['مستحقات الأساتذة', eur(teacherSummary.due), false],
                ['مدفوعات الأساتذة', eur(teacherSummary.paid), false],
                ['المتبقي للأساتذة', eur(teacherSummary.remaining), false],
            ];
        }

        return [
            ['الطلاب', studentSummary.students, false],
            ['الأساتذة', teacherSummary.teachers, false],
            ['مدفوعات الطلاب', eur(studentSummary.paidFees), false],
            ['المتبقي على الطلاب', eur(studentSummary.remainingFees), false],
            ['مدفوعات الأساتذة', eur(teacherSummary.paid), false],
            ['المتبقي للأساتذة', eur(teacherSummary.remaining), false],
        ];
    }, [filters.audience, payload]);

    async function fetchAnalytics() {
        setLoading(true);
        setError('');
        try {
            const { data } = await api.get('/reports/analytics', { params: filters });
            setPayload(data);
            setDetails(null);
            await fetchStudentTable(1, tablePerPage);
        } catch (err) {
            setError(err?.response?.data?.message || 'فشل تحميل بيانات التقارير.');
        } finally {
            setLoading(false);
        }
    }

    async function fetchStudentTable(nextPage = tablePage, nextPerPage = tablePerPage) {
        const params = { ...filters, page: nextPage };
        if (nextPerPage === 'all') params.all = 1;
        else params.per_page = Number(nextPerPage || 10);

        const { data } = await api.get('/reports/students', { params });
        setTableRows(data?.data || []);
        setTableMeta(data?.meta || null);
        setTablePage(Number(data?.meta?.current_page || nextPage || 1));
    }

    async function showDetails(studentId) {
        setError('');
        try {
            const { data } = await api.get(`/reports/students/${studentId}`, { params: filters });
            setDetails(data);
        } catch (err) {
            setError(err?.response?.data?.message || 'فشل تحميل تفاصيل الطالب.');
        }
    }

    function setFilter(key, value) {
        if (key === 'education_level') {
            setFilters((current) => ({ ...current, education_level: value, academic_year: 'all' }));
            return;
        }

        setFilters((current) => ({ ...current, [key]: value }));
    }

    function printComprehensive() {
        window.print();
    }

    useEffect(() => {
        fetchAnalytics();
    }, []);

    return (
        <section className="surface reports-surface">
            <div className="section-head">
                <div>
                    <h3>التقارير والتحليلات</h3>
                    <p>فلاتر متقدمة، تفاصيل الطلاب، رسوم بيانية، وطباعة.</p>
                </div>
                <div className="report-head-actions">
                    <button className="inline-button" onClick={printComprehensive} type="button">طباعة الكل</button>
                    <button className="primary-button" onClick={fetchAnalytics} type="button">{loading ? 'جاري التحميل...' : 'تطبيق الفلاتر'}</button>
                </div>
            </div>

            {error && <div className="error-banner">{error}</div>}

            <button className="inline-button mobile-filter-toggle" onClick={() => setMobileFiltersOpen((current) => !current)} type="button">{mobileFiltersOpen ? 'إخفاء الفلاتر' : 'الفلاتر'}</button>
            <div className={`report-filters mobile-collapsible-filters ${mobileFiltersOpen ? 'is-open' : ''}`}>
                <select value={filters.audience} onChange={(event) => setFilter('audience', event.target.value)}>
                    <option value="all">الكل</option>
                    <option value="students">الطلاب</option>
                    <option value="teachers">الأساتذة</option>
                </select>

                <select value={filters.education_level} onChange={(event) => setFilter('education_level', event.target.value)}>
                    <option value="all">كل المستويات</option>
                    {educationLevels.map((item) => <option key={item} value={item}>{educationLevelLabelsAr[item] || item}</option>)}
                </select>

                <select value={filters.academic_year} onChange={(event) => setFilter('academic_year', event.target.value)} disabled={filters.education_level === 'all'}>
                    <option value="all">كل السنوات الدراسية</option>
                    {yearOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>

                <select value={filters.student_status} onChange={(event) => setFilter('student_status', event.target.value)}>
                    <option value="all">كل حالات الطلاب</option>
                    <option value="active">نشط</option>
                    <option value="inactive">غير نشط</option>
                </select>

                <select value={filters.period_mode} onChange={(event) => setFilter('period_mode', event.target.value)}>
                    <option value="season">فترة موسمية</option>
                    <option value="custom">فترة مخصصة</option>
                </select>

                <input type="date" value={filters.date_from} onChange={(event) => setFilter('date_from', event.target.value)} disabled={filters.period_mode !== 'custom'} />
                <input type="date" value={filters.date_to} onChange={(event) => setFilter('date_to', event.target.value)} disabled={filters.period_mode !== 'custom'} />

                <select value={filters.class_id} onChange={(event) => setFilter('class_id', event.target.value)}>
                    <option value="all">كل الأقسام</option>
                    {classes.map((item) => <option key={item.id} value={item.id}>{item.subject} ({educationLevelLabelsAr[item.education_level] || item.education_level} {item.academic_year})</option>)}
                </select>

                <select value={filters.class_status} onChange={(event) => setFilter('class_status', event.target.value)}>
                    <option value="all">كل حالات الأقسام</option>
                    <option value="active">نشط</option>
                    <option value="inactive">غير نشط</option>
                </select>

                <input placeholder="بحث بالاسم واللقب" value={filters.search} onChange={(event) => setFilter('search', event.target.value)} />
            </div>

            <div className="stats-grid report-summary designer-stats">
                {summaryCards.map(([label, value]) => {
                    const meta = summaryMeta(label);
                    return (
                    <article className="stat-card stat-modern report-stat-card" key={label}>
                        <div className="stat-main report-stat-main">
                            <span>{label}</span>
                            <strong>{value}</strong>
                            <p>
                                <b className={meta.positive ? 'good' : 'bad'}>{meta.accent}</b>
                                {' '}
                                {meta.note}
                            </p>
                        </div>
                        <div className={`stat-icon ${meta.tone}`}>
                            {React.createElement(meta.Icon, { size: 16 })}
                        </div>
                    </article>
                    );
                })}
            </div>

            {filters.audience !== 'teachers' && (
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>الطالب</th>
                                <th>تاريخ الميلاد</th>
                                <th>عدد المواد</th>
                                <th>نسبة الحضور</th>
                                <th>نسبة الغياب</th>
                                <th>إجمالي الرسوم</th>
                                <th>المدفوع</th>
                                <th>المتبقي</th>
                                <th>الرصيد</th>
                                <th>الإجراءات</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tableRows.map((row) => (
                                <tr key={row.id}>
                                    <td>{row.student_name}</td>
                                    <td>{row.birth_date}</td>
                                    <td>{row.subjects_count}</td>
                                    <td>{row.attendance_percentage}</td>
                                    <td>{row.absence_percentage}</td>
                                    <td>{eur(row.total_fees)}</td>
                                    <td>{eur(row.paid_amount)}</td>
                                    <td>{eur(row.remaining_amount)}</td>
                                    <td>{eur(row.balance)}</td>
                                    <td>
                                        <button className="inline-button" onClick={() => showDetails(row.id)} type="button">عرض التفاصيل</button>
                                        <button className="inline-button" onClick={() => window.print()} type="button">طباعة التقرير</button>
                                    </td>
                                </tr>
                            ))}
                            {tableRows.length === 0 && (
                                <tr><td colSpan="10">لا توجد بيانات حسب الفلاتر الحالية.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
            {filters.audience !== 'teachers' && (
                <div className="table-pagination">
                    <div className="table-pagination-controls">
                        <button className="ghost-button" disabled={Number(tableMeta?.current_page || 1) <= 1} onClick={() => fetchStudentTable(Math.max(Number(tableMeta?.current_page || 1) - 1, 1), tablePerPage)} type="button">السابق</button>
                        <select
                            value={tablePerPage}
                            onChange={async (event) => {
                                const value = event.target.value;
                                setTablePerPage(value);
                                await fetchStudentTable(1, value);
                            }}
                        >
                            <option value="10">10</option>
                            <option value="20">20</option>
                            <option value="50">50</option>
                            <option value="100">100</option>
                            <option value="all">الكل</option>
                        </select>
                        <button className="ghost-button" disabled={Number(tableMeta?.current_page || 1) >= Number(tableMeta?.last_page || 1)} onClick={() => fetchStudentTable(Math.min(Number(tableMeta?.current_page || 1) + 1, Number(tableMeta?.last_page || 1)), tablePerPage)} type="button">التالي</button>
                    </div>
                    <div className="table-pagination-meta">الصفحة {Number(tableMeta?.current_page || 1)} من {Number(tableMeta?.last_page || 1)} - الإجمالي {Number(tableMeta?.total || tableRows.length || 0)}</div>
                </div>
            )}

            <div className="chart-grid">
                <ChartCard title="المدفوع مقابل غير المدفوع"><PieChartView data={payload?.charts?.feesStatus || []} /></ChartCard>
                <ChartCard title="الحضور مقابل الغياب"><PieChartView data={payload?.charts?.attendance || []} /></ChartCard>
                <ChartCard title="الطلاب النشطون وغير النشطين"><PieChartView data={payload?.charts?.studentsStatus || []} /></ChartCard>
                <ChartCard title="التسجيلات الجديدة"><BarChartView data={payload?.charts?.registrations || []} bars={[['value', '#7a63f1']]} /></ChartCard>
                <ChartCard title="مقارنة الحضور"><BarChartView data={payload?.charts?.attendanceComparison || []} bars={[['attendance', '#3ecf8e'], ['absence', '#f25f7f']]} /></ChartCard>
                <ChartCard title="مقارنة المدفوعات"><BarChartView data={payload?.charts?.feesComparison || []} bars={[['paid', '#7a63f1'], ['unpaid', '#f9b24e']]} /></ChartCard>
            </div>

            {filters.audience !== 'students' && <section className="surface">
                <div className="section-head compact">
                    <div>
                        <h4>تقرير الأساتذة</h4>
                        <p>أقسام الأستاذ، عدد الطلاب، المستحقات، المدفوعات، والمبالغ المتبقية.</p>
                    </div>
                </div>
                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>الأستاذ</th>
                                <th>المستوى</th>
                                <th>الأقسام</th>
                                <th>الطلاب</th>
                                <th>المستحق</th>
                                <th>المدفوع</th>
                                <th>المتبقي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(payload?.teachers ?? []).map((row) => (
                                <tr key={row.id}>
                                    <td>{row.teacher_name}</td>
                                    <td>{educationLevelLabelsAr[row.education_level] || row.education_level}</td>
                                    <td>{row.classes_count}</td>
                                    <td>{row.students_count}</td>
                                    <td>{eur(row.teacher_due)}</td>
                                    <td>{eur(row.teacher_paid)}</td>
                                    <td>{eur(row.teacher_remaining)}</td>
                                </tr>
                            ))}
                            {(payload?.teachers ?? []).length === 0 && (
                                <tr><td colSpan="7">لا يوجد أساتذة حسب الفلاتر الحالية.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>}

            {details && filters.audience !== 'teachers' && (
                <div className="detail-panel">
                    <div className="section-head">
                        <div>
                            <h3>{details.student.name}</h3>
                            <p>{educationLevelLabelsAr[details.student.education_level] || details.student.education_level} - {details.student.academic_year}</p>
                        </div>
                        <button className="ghost-button" onClick={() => window.print()} type="button">طباعة تقرير الطالب</button>
                    </div>
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>المادة</th>
                                    <th>إجمالي الحصص</th>
                                    <th>حضور</th>
                                    <th>غياب</th>
                                    <th>حصص مدفوعة</th>
                                    <th>حصص متبقية</th>
                                    <th>الرصيد</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.subjects.map((item, index) => (
                                    <tr key={`${item.subject}-${index}`}>
                                        <td>{item.subject}</td>
                                        <td>{item.total_sessions}</td>
                                        <td>{item.attended_sessions}</td>
                                        <td>{item.absent_sessions}</td>
                                        <td>{item.paid_sessions}</td>
                                        <td>{item.remaining_sessions}</td>
                                        <td>{eur(item.balance)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </section>
    );
}

function ChartCard({ children, title }) {
    return <section className="surface"><div className="section-head compact"><h4>{title}</h4></div><div className="chart-box">{children}</div></section>;
}

function PieChartView({ data }) {
    return (
        <ResponsiveContainer height={250} width="100%">
            <PieChart>
                <Pie data={data} dataKey="value" innerRadius={52} outerRadius={88}>
                    {data.map((item, index) => <Cell fill={pieColors[index % pieColors.length]} key={item.name || index} />)}
                </Pie>
                <Tooltip />
                <Legend />
            </PieChart>
        </ResponsiveContainer>
    );
}

function BarChartView({ bars, data }) {
    return (
        <ResponsiveContainer height={250} width="100%">
            <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                {bars.map(([key, color]) => <Bar dataKey={key} fill={color} key={key} radius={[8, 8, 0, 0]} />)}
            </BarChart>
        </ResponsiveContainer>
    );
}

function eur(value) {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Number(value || 0));
}

function summaryMeta(label) {
    const key = String(label || '').toLowerCase();

    if (key === 'الطلاب') return { accent: 'إجمالي', note: 'طلاب مسجلون', positive: true, tone: 'tone-money', Icon: UsersRound };
    if (key === 'الأساتذة') return { accent: 'إجمالي', note: 'أساتذة نشطون', positive: true, tone: 'tone-users', Icon: UserRoundCheck };
    if (key === 'مدفوعات الطلاب') return { accent: 'مدفوع', note: 'رسوم الطلاب', positive: true, tone: 'tone-clients', Icon: Wallet };
    if (key === 'المتبقي على الطلاب') return { accent: 'متبقي', note: 'رسوم الطلاب', positive: false, tone: 'tone-sales', Icon: CircleDollarSign };
    if (key === 'مدفوعات الأساتذة') return { accent: 'مدفوع', note: 'مستحقات الأساتذة', positive: true, tone: 'tone-money', Icon: ShoppingCart };
    if (key === 'المتبقي للأساتذة') return { accent: 'متبقي', note: 'مستحقات الأساتذة', positive: false, tone: 'tone-users', Icon: Wallet };

    if (key === 'إجمالي الرسوم') return { accent: 'إجمالي', note: 'رسوم الطلاب', positive: true, tone: 'tone-clients', Icon: Wallet };
    if (key === 'المدفوع') return { accent: 'مدفوع', note: 'رسوم الطلاب', positive: true, tone: 'tone-clients', Icon: Wallet };
    if (key === 'المتبقي') return { accent: 'متبقي', note: 'رسوم الطلاب', positive: false, tone: 'tone-sales', Icon: CircleDollarSign };
    if (key === 'مستحقات الأساتذة') return { accent: 'إجمالي', note: 'مبالغ مستحقة', positive: true, tone: 'tone-users', Icon: Wallet };

    return { accent: 'total', note: '', positive: true, tone: 'tone-money', Icon: Wallet };
}
