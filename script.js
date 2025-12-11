// File: script.js - PHIÊN BẢN CHUẨN MODEL TIẾNG VIỆT & FULL 27 CHẤT

const MAIN_MODEL_PATH = "./my_model/type_model/";

let model, stageModel, webcam, maxPredictions;
let isRunning = false;
let loopId = null;
let currentFruitKey = ""; 
let isStageModelLoading = false;

// Biến TDEE & Nhu cầu (Mặc định chuẩn FDA cho 27 chất)
let userTDEE = 2000; 
let isPersonalized = false;
let currentWeight = 100;

let userNeeds = { 
    p0: 2000, p1: 50, p2: 78, p3: 275, p4: 28,  // Macro
    p5: 900, p6: 15, p7: 90, p30: 1.2, p31: 1.3, // Vitamin
    p32: 16, p35: 5, p36: 1.3, p55: 400, p57: 120,
    p8: 1000, p9: 18, p10: 4700, p11: 11, p41: 420, // Khoáng
    p42: 700, p43: 0.9, p44: 2.3, p45: 55, p12: 2000, p40: 50
};

// ===================== 1. CAMERA AI (MODEL TIẾNG VIỆT) =====================
async function initCamera() {
    if (isRunning) return;
    const statusMsg = document.getElementById("status-msg");
    const btnStart = document.getElementById("btn-start");
    const btnPause = document.getElementById("btn-pause");
    
    try {
        statusMsg.innerHTML = "⏳ Đang tải model...";
        const modelURL = MAIN_MODEL_PATH + "model.json";
        const metadataURL = MAIN_MODEL_PATH + "metadata.json";
        
        try {
            model = await tmImage.load(modelURL, metadataURL);
        } catch (err) {
            throw new Error("Không tìm thấy model! Kiểm tra thư mục 'my_model/type_model'.");
        }
        
        maxPredictions = model.getTotalClasses();

        // CAMERA SAU
        const flip = false; 
        webcam = new tmImage.Webcam(350, 350, flip); 
        await webcam.setup({ facingMode: "environment" }); 
        await webcam.play();
        loopId = window.requestAnimationFrame(loop);

        document.getElementById("webcam-container").innerHTML = "";
        document.getElementById("webcam-container").appendChild(webcam.canvas);
        
        statusMsg.innerHTML = "✅ AI Đang Hoạt Động";
        statusMsg.style.color = "green";
        btnStart.style.display = "none";
        btnPause.style.display = "inline-block";
        document.getElementById("cam-result-area").style.display = "block";
        isRunning = true;

    } catch (e) {
        statusMsg.innerHTML = "❌ Lỗi: " + e.message;
        alert(e.message);
    }
}

function toggleCamera() {
    const btnPause = document.getElementById("btn-pause");
    const statusMsg = document.getElementById("status-msg");

    if (isRunning) {
        webcam.pause();
        window.cancelAnimationFrame(loopId);
        isRunning = false;
        btnPause.innerText = "Tiếp Tục";
        btnPause.style.background = "#3498db";
        statusMsg.innerHTML = "⏸️ <b>Đã tạm dừng</b> (Giữ nguyên kết quả)";
        statusMsg.style.color = "#e67e22";
    } else {
        webcam.play();
        loopId = window.requestAnimationFrame(loop);
        isRunning = true;
        btnPause.innerText = "Tạm Dừng";
        btnPause.style.background = "linear-gradient(90deg, #f39c12, #e67e22)";
        statusMsg.innerHTML = "✅ AI Đang Hoạt Động";
        statusMsg.style.color = "green";
    }
}

async function loop() {
    webcam.update(); 
    await predict();
    loopId = window.requestAnimationFrame(loop);
}

// --- LOGIC NHẬN DIỆN (DÙNG TRỰC TIẾP TÊN TIẾNG VIỆT) ---
async function predict() {
    const prediction = await model.predict(webcam.canvas);
    let best = prediction[0];
    for (let i = 1; i < maxPredictions; i++) {
        if (prediction[i].probability > best.probability) best = prediction[i];
    }

    const resDiv = document.getElementById("ai-result");
    const stageDiv = document.getElementById("ai-stage");
    const noteDiv = document.getElementById("ai-note");
    const summaryDiv = document.getElementById("ai-nutrition-summary");

    if (best.probability > 0.8) {
        let detectedName = best.className; // Model trả về: "Chuối", "Xoài"...
        let confidence = (best.probability * 100).toFixed(0);
        
        // TÌM TRONG DATA.JS (Dùng trực tiếp tên detectedName)
        let fruitInfo = null;
        let fruitKey = detectedName; 

        // 1. Tìm chính xác
        if (FRUIT_DATA[detectedName]) {
            fruitInfo = FRUIT_DATA[detectedName];
        } 
        // 2. Tìm chứa nhau (đề phòng model tên dài "Chuối Tiêu" vs data "Chuối")
        else {
            for (const key in FRUIT_DATA) {
                if (detectedName.includes(key) || key.includes(detectedName)) {
                    fruitInfo = FRUIT_DATA[key];
                    fruitKey = key;
                    break;
                }
            }
        }

        if (fruitInfo) {
            // HIỆN TÊN (BÊN TRÁI)
            resDiv.innerHTML = `<span style="color:#27ae60">${fruitInfo.name_vi || fruitKey}</span> <small>(${confidence}%)</small>`;

            // HIỆN TÓM TẮT DINH DƯỠNG
            if (fruitInfo.general_nutrition) {
                summaryDiv.style.display = "block";
                let list = "<ul style='margin:0; padding-left:20px;'>";
                fruitInfo.general_nutrition.slice(0, 3).forEach(line => {
                    list += `<li>${line.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')}</li>`;
                });
                list += "</ul>";
                summaryDiv.innerHTML = list;
            }

            // XỬ LÝ GIAI ĐOẠN
            if (fruitInfo.stage_model_path) {
                if (fruitKey !== currentFruitKey) {
                    currentFruitKey = fruitKey;
                    loadStageModel(fruitInfo.stage_model_path);
                    stageDiv.innerHTML = "<small style='color:blue'>Đang tải độ chín...</small>";
                    noteDiv.style.display = "none";
                } 
                else if (stageModel && !isStageModelLoading) {
                    await predictStage(fruitInfo);
                }
            } else {
                currentFruitKey = fruitKey;
                stageModel = null;
                stageDiv.innerText = "";
                noteDiv.style.display = "none";
            }

        } else {
            // Nhận diện nhưng chưa có trong data
            resDiv.innerHTML = `<span style="color:red">${detectedName}</span> <small>(Chưa có Data)</small>`;
            stageDiv.innerText = "";
            noteDiv.style.display = "none";
            summaryDiv.style.display = "none";
        }
    } else {
        resDiv.innerText = "Đang phân tích...";
        stageDiv.innerText = "";
        noteDiv.style.display = "none";
        summaryDiv.style.display = "none";
    }
}

async function loadStageModel(path) {
    isStageModelLoading = true; stageModel = null;
    try { stageModel = await tmImage.load(path + "model.json", path + "metadata.json"); isStageModelLoading = false; } 
    catch (e) { console.error(e); isStageModelLoading = false; }
}

async function predictStage(fruitInfo) {
    if (!stageModel) return;
    const prediction = await stageModel.predict(webcam.canvas);
    let best = prediction[0];
    for (let i = 1; i < prediction.length; i++) if (prediction[i].probability > best.probability) best = prediction[i];

    if (best.probability > 0.6) {
        let stageName = best.className; 
        let noteText = "";
        let displayName = stageName;

        if (fruitInfo.classes) {
            if (fruitInfo.classes[stageName]) {
                noteText = fruitInfo.classes[stageName].note;
                displayName = fruitInfo.classes[stageName].display_name;
            } else {
                for (const clsKey in fruitInfo.classes) {
                    if (stageName.includes(clsKey) || clsKey.includes(stageName)) {
                        noteText = fruitInfo.classes[clsKey].note;
                        displayName = fruitInfo.classes[clsKey].display_name;
                        break;
                    }
                }
            }
        }
        document.getElementById("ai-stage").innerHTML = `Trạng thái: <span style="color:#e67e22">${displayName}</span>`;
        if (noteText) {
            const noteDiv = document.getElementById("ai-note");
            noteDiv.style.display = "block";
            noteDiv.innerHTML = `💡 <b>Lời khuyên:</b> ${noteText}`;
        }
    }
}

// ===================== 3. TRA CỨU & BẢNG DINH DƯỠNG (HOẠT ĐỘNG RIÊNG) =====================

function calculatePersonalizedNeeds() {
    const gender = document.getElementById("gender").value;
    const age = parseInt(document.getElementById("age").value);
    const h = parseInt(document.getElementById("height").value);
    const w = parseInt(document.getElementById("weight").value);
    
    if (!age || !h || !w) { alert("Nhập đủ thông tin!"); return; }

    let bmr = 10 * w + 6.25 * h - 5 * age;
    if (gender === "male") bmr += 5; else bmr -= 161;
    userTDEE = (bmr * 1.375).toFixed(0);
    
    // Cập nhật nhu cầu cơ bản dựa trên TDEE
    userNeeds.p0 = userTDEE;
    
    // Logic Vitamin nâng cao (Demo)
    if(gender === "male") { userNeeds.p5=900; userNeeds.p7=90; userNeeds.p9=8; }
    else { userNeeds.p5=700; userNeeds.p7=75; userNeeds.p9=18; }

    isPersonalized = true;
    document.getElementById("tdee-msg").innerHTML = `✅ Nhu cầu của bạn: <b>${userTDEE} kcal/ngày</b>`;
    updateWeight();
}

function doSearch() { const term = document.getElementById("searchIn").value.trim(); if(term) displayNutritionTable(term); }

function updateWeight() {
    currentWeight = document.getElementById("wRange").value;
    document.getElementById("wVal").innerText = currentWeight;
    const currentName = document.getElementById("resName").innerText.split(' (')[0];
    if (currentName) displayNutritionTable(currentName);
}

// HÀM VẼ BẢNG CÓ THANH MÀU (KHÔNG LIÊN QUAN CAMERA)
function displayNutritionTable(name) {
    if (typeof NUTRITION_DB === 'undefined') return;
    
    let data = NUTRITION_DB[name];
    if (!data) {
        for (const key in NUTRITION_DB) {
            if (key.toLowerCase().includes(name.toLowerCase())) { data = NUTRITION_DB[key]; name = key; break; }
        }
    }
    if (!data) return;

    document.getElementById("resName").innerText = `${name} (${currentWeight}g)`;
    document.getElementById("resPanel").style.display = "block";

    const percentHeader = isPersonalized ? "% Nhu cầu (Của Bạn)" : "% DV (Chuẩn)";
    
    let html = `<thead><tr><th width="30%">Chỉ số</th><th width="20%">Giá trị</th><th width="25%">${percentHeader}</th><th width="25%">Lợi ích</th></tr></thead><tbody>`;

    // DUYỆT QUA TẤT CẢ 27 CHỈ SỐ
    if (typeof NUTRITION_KEYS !== 'undefined') {
        NUTRITION_KEYS.forEach(k => {
            let val = (data[k.id] * currentWeight / 100);
            
            // Chỉ hiện nếu có giá trị hoặc là Calo
            if (val > 0 || k.id === "p0") {
                let need = userNeeds[k.id] || 100; // Tránh chia 0
                let percent = (val / need * 100);
                
                let barColor = "#27ae60"; 
                if (k.id === "p0" && percent > 20) barColor = "#e74c3c";
                else if (percent > 50) barColor = "#f1c40f";

                html += `<tr>
                    <td><b>${k.name}</b></td>
                    <td>${val.toFixed(1)} ${k.unit}</td>
                    <td>
                        <div class="percent-text">${percent.toFixed(1)}%</div>
                        <div class="bar-container"><div class="bar-fill" style="width:${Math.min(percent, 100)}%; background:${barColor}"></div></div>
                    </td>
                    <td style="font-size:0.85em; color:#555;">${k.benefit || ""}</td>
                </tr>`;
            }
        });
    }
    document.getElementById("nutriTable").innerHTML = html + "</tbody>";
}

// Bảng xếp hạng
function updateRanking() {
    const keyId = document.getElementById("sortSelect").value;
    if (!keyId || typeof NUTRITION_DB === 'undefined') return;
    const keyInfo = NUTRITION_KEYS.find(k => k.id === keyId);
    let arr = Object.keys(NUTRITION_DB).map(n => ({ name: n, val: NUTRITION_DB[n][keyId] || 0 }));
    arr.sort((a,b) => b.val - a.val);
    let html = `<table style="margin:0; background:transparent;">`;
    for(let i=0; i<Math.min(10, arr.length); i++) {
        if (arr[i].val > 0) {
            html += `<tr class="rank-row"><td style="border:none;">#${i+1} ${arr[i].name}</td><td style="border:none; text-align:right;"><b>${arr[i].val.toFixed(1)} ${keyInfo.unit}</b></td></tr>`;
        }
    }
    document.getElementById("rankPanel").innerHTML = html + "</table>";
}

// Khởi tạo
document.addEventListener("DOMContentLoaded", () => {
    if (typeof NUTRITION_DB !== 'undefined') {
        const dl = document.getElementById("dbList");
        Object.keys(NUTRITION_DB).forEach(n => {
            let op = document.createElement("option"); op.value = n; dl.appendChild(op);
        });
    }
    if (typeof NUTRITION_KEYS !== 'undefined') {
        const sl = document.getElementById("sortSelect");
        NUTRITION_KEYS.forEach(k => {
            let op = document.createElement("option"); op.value = k.id; op.innerText = k.name; sl.appendChild(op);
        });
        sl.value = "p7"; updateRanking();
    }
});