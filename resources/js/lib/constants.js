export const languages = [
    { value: 'ar', label: 'العربية' },
    { value: 'fr', label: 'Français' },
];

export const educationLevels = ['Preschool', 'Primary', 'Middle school', 'High school', 'University'];

export const academicYearsByLevel = {
    Preschool: ['3', '4', '5'],
    Primary: ['1', '2', '3', '4', '5'],
    'Middle school': ['1', '2', '3', '4'],
    'High school': ['1', '2', '3'],
    University: ['1', '2', '3', '4', '5'],
};

export const statuses = ['active', 'inactive'];
export const classroomStatuses = ['active', 'inactive'];
export const paymentMethods = [
    { value: 'payment_per_session', label: 'Payment per session' },
    { value: 'payment_per_month', label: 'Payment per month' },
    { value: 'payment_per_student_present', label: 'Payment per student present' },
];
export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const educationLevelLabelsAr = {
    Preschool: 'تمهيدي',
    Primary: 'ابتدائي',
    'Middle school': 'متوسط',
    'High school': 'ثانوي',
    University: 'جامعي',
};

export const weekdayLabelsAr = {
    Monday: 'الإثنين',
    Tuesday: 'الثلاثاء',
    Wednesday: 'الأربعاء',
    Thursday: 'الخميس',
    Friday: 'الجمعة',
    Saturday: 'السبت',
    Sunday: 'الأحد',
};

export const statusLabelsAr = {
    active: 'نشط',
    inactive: 'غير نشط',
    paid: 'مدفوع',
    pending: 'قيد الانتظار',
};
