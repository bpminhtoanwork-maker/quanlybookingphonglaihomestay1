let bookings = JSON.parse(localStorage.getItem('homestay_v20_db')) || [];
let users = JSON.parse(localStorage.getItem('homestay_users')) || [];
let currentUser = JSON.parse(localStorage.getItem('homestay_current_user')) || null;
const roomsCount = 10;
let weeklyOffset = 0;

// --- 1. KHỞI TẠO ---
function init() {
    if (currentUser) {
        document.getElementById('auth-screen').classList.add('hidden');
        document.getElementById('main-app').classList.remove('hidden');
        document.getElementById('user-display').innerText = `Chủ nhà: ${currentUser.name}`;
        
        // Mặc định set ngày cho các bộ lọc
        const todayStr = new Date().toISOString().split('T')[0];
        document.querySelectorAll('input[type="date"], input[type="month"]').forEach(el => {
            if(!el.value) el.value = el.type === 'month' ? todayStr.substring(0, 7) : todayStr;
        });
        
        renderRooms(); // Tự động chạy sơ đồ phòng
    }
    // Load R1-R10
    const rSelect = document.getElementById('bk-room-id');
    if (rSelect) {
        rSelect.innerHTML = "";
        for (let i = 1; i <= roomsCount; i++) rSelect.innerHTML += `<option value="R${i}">Phòng R${i}</option>`;
    }
}

// --- 2. SƠ ĐỒ PHÒNG (DỮ LIỆU THỜI GIAN THỰC) ---
function renderRooms() {
    const gOcc = document.getElementById('grid-occupied'), 
          gOut = document.getElementById('grid-checkout'), 
          gIn = document.getElementById('grid-checkin');
    
    gOcc.innerHTML = ''; gOut.innerHTML = ''; gIn.innerHTML = '';
    const today = new Date().toISOString().split('T')[0];

    for(let i=1; i<=roomsCount; i++) {
        const rid = `R${i}`;
        
        // Khách đang ở: Today nằm trong khoảng [CheckIn, CheckOut)
        const active = bookings.find(b => rid === b.roomId && (today >= b.checkIn && today < b.checkOut));
        // Khách trả phòng hôm nay: CheckOut đúng bằng Today
        const checkingOut = bookings.find(b => rid === b.roomId && b.checkOut === today);
        // Khách nhận phòng hôm nay: CheckIn đúng bằng Today
        const checkingIn = bookings.find(b => rid === b.roomId && b.checkIn === today);

        if (active) gOcc.innerHTML += createCard(rid, active.name, 'border-red-500');
        if (checkingOut) gOut.innerHTML += createCard(rid, checkingOut.name, 'border-orange-500');
        if (checkingIn) gIn.innerHTML += createCard(rid, checkingIn.name, 'border-amber-500');
    }
    // Thông báo nếu trống
    if(!gOcc.innerHTML) gOcc.innerHTML = '<p class="text-slate-400 italic text-xs">Không có khách đang lưu trú</p>';
    if(!gOut.innerHTML) gOut.innerHTML = '<p class="text-slate-400 italic text-xs">Không có phòng trả hôm nay</p>';
    if(!gIn.innerHTML) gIn.innerHTML = '<p class="text-slate-400 italic text-xs">Không có khách đến hôm nay</p>';
}

// --- 3. BẢNG 7 NGÀY (FIX LOGIC ĐÊM LƯU TRÚ) ---
function renderWeeklyGrid() {
    const table = document.getElementById('table-weekly-grid');
    const rangeLabel = document.getElementById('weekly-grid-range');
    table.innerHTML = '';
    
    let mon = getMonday(new Date()); 
    mon.setDate(mon.getDate() + (weeklyOffset * 7));
    mon.setHours(0,0,0,0);

    const dates = []; 
    const header = document.createElement('tr'); 
    header.innerHTML = '<th>Phòng</th>';
    
    for (let i = 0; i < 7; i++) {
        let d = new Date(mon);
        d.setDate(mon.getDate() + i);
        const dStr = d.toISOString().split('T')[0];
        dates.push(dStr);
        header.innerHTML += `<th>${d.toLocaleDateString('vi-VN', {weekday: 'short', day: '2-digit'})}/${d.getMonth()+1}</th>`;
    }
    table.appendChild(header);
    rangeLabel.innerText = `${dates[0]} đến ${dates[6]}`;

    for (let r = 1; r <= roomsCount; r++) {
        const rid = `R${r}`;
        const row = document.createElement('tr'); 
        row.innerHTML = `<td class="font-bold text-indigo-700 bg-slate-50">${rid}</td>`;
        
        dates.forEach(dt => {
            // LOGIC: dt >= b.checkIn && dt < b.checkOut (Chỉ hiện đêm lưu trú)
            const b = bookings.find(bk => bk.roomId === rid && (dt >= bk.checkIn && dt < bk.checkOut));
            row.innerHTML += b ? `<td class="cell-booked">${b.name}</td>` : `<td>-</td>`;
        });
        table.appendChild(row);
    }
}

// --- 4. CÁC TÍNH NĂNG KHÁC ---
function addBooking() {
    const name = document.getElementById('bk-name').value.trim();
    const phone = document.getElementById('bk-phone').value.trim();
    const cin = document.getElementById('bk-in').value;
    const cout = document.getElementById('bk-out').value;
    const rid = document.getElementById('bk-room-id').value;
    const price = document.getElementById('bk-price').value;

    if (!name || !cin || !cout) return showToast("Vui lòng điền đủ thông tin!", "error");
    if (cin >= cout) return showToast("Ngày trả phòng phải sau ngày nhận!", "error");

    const isConflict = bookings.some(b => b.roomId === rid && (cin < b.checkOut && cout > b.checkIn));
    if (isConflict) return showToast("Trùng lịch phòng!", "error");

    let finalPrice = parseInt(price) || 0;
    if (!finalPrice) {
        let c = new Date(cin);
        while(c < new Date(cout)) { 
            finalPrice += (c.getDay()===5||c.getDay()===6) ? 1500000 : 1200000;
            c.setDate(c.getDate()+1);
        }
    }

    bookings.push({ name, phone, roomId: rid, checkIn: cin, checkOut: cout, totalPrice: finalPrice, id: Date.now() });
    localStorage.setItem('homestay_v20_db', JSON.stringify(bookings));
    showToast(`Đã lưu đặt phòng ${rid}`);
    switchTab('rooms');
}

function renderReports() {
    renderWeeklyGrid();
    renderKPI();
    renderDetailedReport();
    renderWarnings();
}

// Các hàm phụ trợ thống nhất
function getMonday(d) { d = new Date(d); let day = d.getDay(); return new Date(d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))); }
function moveWeeklyGrid(d) { weeklyOffset += d; renderWeeklyGrid(); }
function createCard(r, n, c) { return `<div class="room-card ${c} p-4 shadow-sm border-t-8 animate-fade-in"><span class="text-xs font-black text-slate-400">${r}</span><p class="font-bold truncate mt-2 text-indigo-800">${n}</p></div>`; }
function switchTab(t) {
    document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
    document.getElementById(`sec-${t}`).classList.remove('hidden');
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('tab-active'));
    document.getElementById(`btn-${t}`).classList.add('tab-active');
    if(t === 'rooms') renderRooms();
    if(t === 'reports') renderReports();
}
function showToast(m, t='success') {
    const c = document.getElementById('toast-container'), toast = document.createElement('div');
    toast.className = `p-4 rounded-xl text-white font-bold bg-${t==='success'?'emerald':'rose'}-500 shadow-lg animate-fade-in`;
    toast.innerText = m; c.appendChild(toast); setTimeout(() => toast.remove(), 3000);
}

// Code Auth và KPI giữ nguyên logic v19...
function handleAuth() {
    const phone = document.getElementById('auth-phone').value.trim();
    const isRegister = !document.getElementById('register-fields').classList.contains('hidden');
    if (isRegister) {
        const name = document.getElementById('auth-name').value.trim();
        users.push({ phone, name });
        localStorage.setItem('homestay_users', JSON.stringify(users));
        showToast("Đăng ký thành công!"); toggleAuthMode();
    } else {
        const user = users.find(u => u.phone === phone);
        if (user) { currentUser = user; localStorage.setItem('homestay_current_user', JSON.stringify(user)); init(); }
        else showToast("SĐT chưa đăng ký!", "error");
    }
}
function toggleAuthMode() { document.getElementById('register-fields').classList.toggle('hidden'); }
function logout() { localStorage.removeItem('homestay_current_user'); location.reload(); }

window.onload = init;