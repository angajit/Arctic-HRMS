/* ===== Arctic HRMS — Multi-Specialty 600-Bed Hospital Hierarchy Builder (On-Demand Admin Tool) ===== */
'use strict';

/*
  Realistic Indian 600-bed multi-specialty hospital org structure.
  Note: Never auto-runs on new companies onboarded by Arctic Super Admin.
  Company Admin invokes it on-demand from Company Settings or Employee Directory.
  Reuses any existing Managing Director / Upper Authority, departments, and sub-departments.
*/

const _HOSP_FIRST_M = [
  'Arindam', 'Soumitra', 'Debashis', 'Subrata', 'Kausik', 'Sujoy', 'Arup', 'Pradip', 'Manoj', 'Rakesh',
  'Siddharth', 'Anirban', 'Ritwik', 'Tathagata', 'Partha', 'Gautam', 'Bikash', 'Sandip', 'Ranjan', 'Tapas',
  'Rajesh', 'Suresh', 'Mahesh', 'Dinesh', 'Naveen', 'Deepak', 'Ashok', 'Sanjay', 'Pankaj', 'Amit',
  'Vivek', 'Harish', 'Kiran', 'Prakash', 'Sandeep', 'Nikhil', 'Rohan', 'Aditya', 'Kunal', 'Manish',
  'Arjun', 'Devraj', 'Hemant', 'Jagdish', 'Kamlesh', 'Lalit', 'Mukesh', 'Nitin', 'Omprakash', 'Pramod',
  'Subham', 'Sagar', 'Tanmay', 'Ujjwal', 'Varun', 'Yash', 'Biswajit', 'Chiranjit', 'Dipankar', 'Indranil',
  'Joydeep', 'Krishnendu', 'Mainak', 'Niladri', 'Prosenjit', 'Rupam', 'Saikat', 'Suman', 'Tuhin', 'Ankur',
  'Bhaskar', 'Chandan', 'Debabrata', 'Hitesh', 'Ishaan', 'Jatin', 'Kartik', 'Mohit', 'Neeraj', 'Pranav'
];

const _HOSP_FIRST_F = [
  'Ananya', 'Mousumi', 'Barnali', 'Sushmita', 'Priyanka', 'Debolina', 'Madhumita', 'Nandita', 'Piyali', 'Rituparna',
  'Sarmistha', 'Tanusree', 'Urmila', 'Keya', 'Lopa', 'Maitreyi', 'Oindrila', 'Paramita', 'Rimjhim', 'Sayantani',
  'Sunita', 'Kavita', 'Meera', 'Anjali', 'Pooja', 'Neha', 'Shweta', 'Divya', 'Sneha', 'Rekha',
  'Geeta', 'Lakshmi', 'Padma', 'Savita', 'Usha', 'Vandana', 'Archana', 'Bhavna', 'Chitra', 'Deepika',
  'Hema', 'Indira', 'Jyoti', 'Kamala', 'Manisha', 'Nirmala', 'Prabha', 'Radha', 'Sarita', 'Shilpa',
  'Aishwarya', 'Aparna', 'Ishita', 'Koyel', 'Laboni', 'Malabika', 'Payel', 'Rimi', 'Sanchita', 'Shreya',
  'Smriti', 'Sohini', 'Soma', 'Sudipa', 'Sukla', 'Supriti', 'Swagata', 'Tithi', 'Trisha', 'Upasana',
  'Nivedita', 'Kalyani', 'Suchitra', 'Basanti', 'Malati', 'Padmini', 'Roshni', 'Komal', 'Preeti', 'Seema'
];

const _HOSP_LAST = [
  'Banerjee', 'Chatterjee', 'Mukherjee', 'Bhattacharya', 'Ghosh', 'Bose', 'Sen', 'Dutta', 'Roy', 'Das',
  'Sarkar', 'Sengupta', 'Majumdar', 'Chakraborty', 'Mitra', 'Nandi', 'Kundu', 'Mondal', 'Pal', 'Biswas',
  'Saha', 'Ganguly', 'Lahiri', 'Guha', 'Halder', 'Dey', 'Kar', 'Patra', 'Manna', 'Bera',
  'Sharma', 'Verma', 'Nair', 'Menon', 'Iyer', 'Reddy', 'Rao', 'Patel', 'Kulkarni', 'Joshi',
  'Deshmukh', 'Pillai', 'Thomas', 'Mathew', 'Joseph', 'George', 'Singh', 'Mishra', 'Tiwari', 'Pandey',
  'Sinha', 'Prasad', 'Kumar', 'Yadav', 'Chauhan', 'Thakur', 'Malhotra', 'Kapoor', 'Mehta', 'Bhat'
];

const _HOSP_BANKS = [
  ['State Bank of India', 'SBIN0004218'],
  ['HDFC Bank', 'HDFC0000842'],
  ['ICICI Bank', 'ICIC0001204'],
  ['Axis Bank', 'UTIB0000319'],
  ['Punjab National Bank', 'PUNB0018400'],
  ['Bank of Baroda', 'BARB0KOLKAT'],
  ['Canara Bank', 'CNRB0002741'],
  ['Union Bank of India', 'UBIN0534820']
];

const _HOSP_AREAS = [
  'Salt Lake Sector II', 'New Town Action Area I', 'Ballygunge Place', 'Behala Chowrasta',
  'Gariahat Road', 'Jadavpur Central', 'Dum Dum Cantonment', 'Tollygunge Circular Road',
  'Lake Town Block A', 'Kasba Industrial Area', 'Baguiati Main Road', 'Rajarhat Gopalpur',
  'Barrackpore Trunk Road', 'Sodepur Station Road', 'Park Circus Seven Point', 'Kankurgachi VIP Road',
  'Shyambazar Five Point', 'Alipore Road', 'Rashbehari Avenue', 'Southern Avenue'
];

const _HOSP_PREV_EMP = [
  'Apollo Gleneagles Hospital', 'Fortis Hospital', 'AMRI Hospitals', 'Medica Superspecialty Hospital',
  'Peerless Hospital', 'Woodlands Multispeciality Hospital', 'Manipal Hospitals', 'Desun Hospital',
  'CMRI Hospital', 'Narayana Health', 'Max Healthcare', 'KIMS Hospital',
  'Ruby General Hospital', 'Belle Vue Clinic', 'ILS Hospitals', 'Charnock Hospital'
];

const _HOSP_BG = ['A+', 'B+', 'O+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];
const _HOSP_RELATIONS = ['Spouse', 'Father', 'Mother', 'Brother', 'Sister'];

/* Deterministic PRNG for clean, repeatable codes/phones/DOBs */
function _hospRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _hospPick(arr, rng) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function _hospEmailDomain(co) {
  let d = String(co?.domain || '').trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (d.includes('@')) d = d.split('@').pop();
  if (!d || !d.includes('.') || d === 'example.com') {
    const slug = slugify(co?.name || 'hospital').slice(0, 20) || 'hospital';
    d = `${slug}.com`;
  }
  return d;
}

function _hospCity(co) {
  return (co?.city || 'Kolkata').trim();
}

function _hospShiftFor(shifts, pref) {
  const map = {
    GEN: ['GEN', 'G', 'DAY'],
    MOR: ['MOR', 'M', 'A'],
    EVE: ['EVE', 'E', 'B'],
    NGT: ['NGT', 'N', 'C']
  };
  const candidates = map[pref] || ['GEN'];
  for (const c of candidates) {
    const hit = shifts.find(s => String(s.code || '').toUpperCase() === c);
    if (hit) return hit;
  }
  return shifts[0] || { id: '', code: 'GEN', wo: [0] };
}

function _hospSalary(basic, co, isDoctor = false) {
  const b = Math.round(basic / 100) * 100;
  const daPct = isDoctor ? 0 : 10;
  const hraPct = b >= 60000 ? 40 : (b >= 25000 ? 35 : 30);
  const conv = b >= 50000 ? 3200 : (b >= 22000 ? 1600 : 1000);
  const spec = isDoctor ? Math.round(b * 0.25 / 100) * 100 : Math.round(b * 0.1 / 100) * 100;
  const medical = b >= 50000 ? 2500 : (b >= 22000 ? 1250 : 750);
  const estGross = b + Math.round(b * daPct / 100) + Math.round(b * hraPct / 100) + conv + spec + medical;
  const esicThr = Number(co?.settings?.esicThreshold) || 21000;
  return {
    basic: b,
    daMode: 'pct', daPct, daFlat: 0,
    hraMode: 'pct', hraPct, hraFlat: 0,
    conv, spec, medical, hostel: 0, otherAllow: 0,
    pfEnabled: b < 150000,
    pfCapApply: true,
    esicEnabled: estGross <= esicThr,
    ptEnabled: true,
    ptAmount: Number(co?.settings?.ptDefault) || 200,
    tdsFlat: b >= 120000 ? Math.round(estGross * 0.12 / 100) * 100 : (b >= 70000 ? Math.round(estGross * 0.06 / 100) * 100 : 0)
  };
}

function _hospBlueprint(scale = 'standard') {
  // scale: 'standard' (~215 staff) | 'full' (~490 staff)
  const f = scale === 'full' ? 2.4 : 1;
  const cnt = n => Math.max(1, Math.round(n * f));

  return [
    {
      code: 'ADM', name: 'Administration & Operations',
      gm: { des: 'General Manager - Operations', role: 'General Manager', basic: 118000, edu: 'MBA (Hospital Administration)', gender: 'M' },
      subs: [
        {
          code: 'ADM-OP', name: 'Hospital Operations & Quality',
          lead: { des: 'Operations Manager', role: 'Manager', basic: 64000, edu: 'MHA', gender: 'M' },
          staff: [
            { des: 'Quality & NABH Coordinator', count: cnt(1), basic: 36000, edu: 'MHA', shift: 'GEN' },
            { des: 'Patient Relations Officer', count: cnt(2), basic: 24000, edu: 'BBA / MBA', shift: 'MOR', altShift: 'EVE' },
            { des: 'Front Office Supervisor', count: cnt(1), basic: 28000, edu: 'B.Com', shift: 'GEN' },
            { des: 'Receptionist & Admission Coordinator', count: cnt(3), basic: 18000, edu: 'Graduate', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'ADM-MR', name: 'Medical Records (MRD)',
          lead: { des: 'MRD Manager', role: 'Manager', basic: 44000, edu: 'PG Diploma (MRD)', gender: 'F' },
          staff: [
            { des: 'Medical Records Officer', count: cnt(2), basic: 23000, edu: 'B.Sc / MRD', shift: 'GEN' },
            { des: 'Medical Coding Executive', count: cnt(2), basic: 22000, edu: 'B.Sc Life Sciences', shift: 'GEN' }
          ]
        }
      ]
    },
    {
      code: 'MED', name: 'Medical Services & Clinical',
      gm: { des: 'Medical Director', role: 'General Manager', basic: 165000, edu: 'MD (Internal Medicine), MHA', gender: 'M', doctor: true },
      subs: [
        {
          code: 'MED-GM', name: 'General Medicine',
          lead: { des: 'HOD - General Medicine', role: 'Manager', basic: 122000, edu: 'MD (General Medicine)', gender: 'M', doctor: true },
          staff: [
            { des: 'Senior Consultant Physician', count: cnt(2), basic: 98000, edu: 'MD (Medicine)', shift: 'GEN', doctor: true },
            { des: 'Consultant Physician', count: cnt(2), basic: 74000, edu: 'MD (Medicine)', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'Resident Medical Officer (RMO)', count: cnt(3), basic: 46000, edu: 'MBBS', shift: 'MOR', altShift: 'NGT', doctor: true }
          ]
        },
        {
          code: 'MED-CR', name: 'Cardiology',
          lead: { des: 'HOD - Cardiology', role: 'Manager', basic: 145000, edu: 'DM (Cardiology)', gender: 'M', doctor: true },
          staff: [
            { des: 'Interventional Cardiologist', count: cnt(2), basic: 118000, edu: 'DM (Cardiology)', shift: 'GEN', doctor: true },
            { des: 'Cardiology Resident', count: cnt(2), basic: 48000, edu: 'MD (Medicine)', shift: 'MOR', altShift: 'NGT', doctor: true },
            { des: 'Cath Lab & Echo Technician', count: cnt(2), basic: 26000, edu: 'B.Sc Cardiac Care', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'MED-SR', name: 'General & Laparoscopic Surgery',
          lead: { des: 'HOD - General Surgery', role: 'Manager', basic: 132000, edu: 'MS (General Surgery)', gender: 'M', doctor: true },
          staff: [
            { des: 'Senior Consultant Surgeon', count: cnt(2), basic: 104000, edu: 'MS (Surgery)', shift: 'GEN', doctor: true },
            { des: 'Surgical Resident', count: cnt(2), basic: 46000, edu: 'MBBS', shift: 'MOR', altShift: 'NGT', doctor: true }
          ]
        },
        {
          code: 'MED-OR', name: 'Orthopaedics & Trauma',
          lead: { des: 'HOD - Orthopaedics', role: 'Manager', basic: 128000, edu: 'MS (Orthopaedics)', gender: 'M', doctor: true },
          staff: [
            { des: 'Consultant Orthopaedic Surgeon', count: cnt(2), basic: 94000, edu: 'MS (Ortho)', shift: 'GEN', doctor: true },
            { des: 'Orthopaedic Resident', count: cnt(2), basic: 45000, edu: 'MBBS', shift: 'EVE', altShift: 'NGT', doctor: true }
          ]
        },
        {
          code: 'MED-PD', name: 'Paediatrics & NICU',
          lead: { des: 'HOD - Paediatrics', role: 'Manager', basic: 122000, edu: 'MD (Paediatrics)', gender: 'F', doctor: true },
          staff: [
            { des: 'Neonatologist', count: cnt(1), basic: 102000, edu: 'DM (Neonatology)', shift: 'GEN', doctor: true },
            { des: 'Consultant Paediatrician', count: cnt(2), basic: 78000, edu: 'MD (Paediatrics)', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'Paediatric Resident', count: cnt(2), basic: 44000, edu: 'MBBS / DCH', shift: 'NGT', altShift: 'MOR', doctor: true }
          ]
        },
        {
          code: 'MED-GY', name: 'Obstetrics & Gynaecology',
          lead: { des: 'HOD - OBG', role: 'Manager', basic: 124000, edu: 'MS (OBG)', gender: 'F', doctor: true },
          staff: [
            { des: 'Consultant Gynaecologist', count: cnt(2), basic: 84000, edu: 'MS (OBG)', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'OBG Resident', count: cnt(2), basic: 45000, edu: 'MBBS / DGO', shift: 'NGT', altShift: 'MOR', doctor: true }
          ]
        }
      ]
    },
    {
      code: 'CCU', name: 'Critical Care & Emergency',
      gm: { des: 'GM - Critical Care & Emergency', role: 'General Manager', basic: 148000, edu: 'MD, IDCCM (Critical Care)', gender: 'M', doctor: true },
      subs: [
        {
          code: 'CCU-ER', name: 'Emergency & Casualty (24x7)',
          lead: { des: 'Emergency Medicine HOD', role: 'Manager', basic: 108000, edu: 'MD (Emergency Medicine)', gender: 'M', doctor: true },
          staff: [
            { des: 'Emergency Physician', count: cnt(2), basic: 76000, edu: 'MEM / MD (EM)', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'Casualty Medical Officer (CMO)', count: cnt(3), basic: 48000, edu: 'MBBS', shift: 'NGT', altShift: 'EVE', doctor: true },
            { des: 'EMT Paramedic', count: cnt(3), basic: 22000, edu: 'B.Sc Emergency Care', shift: 'MOR', altShift: 'NGT' }
          ]
        },
        {
          code: 'CCU-IC', name: 'ICU, MICU, SICU & HDU',
          lead: { des: 'Chief Intensivist', role: 'Manager', basic: 118000, edu: 'MD, FNB (Critical Care)', gender: 'M', doctor: true },
          staff: [
            { des: 'Critical Care Specialist', count: cnt(2), basic: 88000, edu: 'IDCCM', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'ICU Registrar', count: cnt(3), basic: 50000, edu: 'MBBS / DA', shift: 'NGT', altShift: 'MOR', doctor: true },
            { des: 'Respiratory Therapist', count: cnt(2), basic: 26000, edu: 'B.Sc Respiratory Care', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'CCU-OT', name: 'Operation Theatre & Anaesthesia',
          lead: { des: 'Chief Anaesthesiologist', role: 'Manager', basic: 122000, edu: 'MD (Anaesthesiology)', gender: 'F', doctor: true },
          staff: [
            { des: 'Consultant Anaesthesiologist', count: cnt(2), basic: 88000, edu: 'MD (Anaesthesia)', shift: 'GEN', doctor: true },
            { des: 'OT Technician', count: cnt(4), basic: 22000, edu: 'B.Sc OT Technology', shift: 'MOR', altShift: 'EVE' },
            { des: 'CSSD Technician', count: cnt(2), basic: 19000, edu: 'Diploma in CSSD', shift: 'MOR', altShift: 'EVE' }
          ]
        }
      ]
    },
    {
      code: 'NUR', name: 'Nursing Services',
      gm: { des: 'Chief Nursing Officer (CNO)', role: 'General Manager', basic: 98000, edu: 'M.Sc Nursing', gender: 'F' },
      subs: [
        {
          code: 'NUR-WD', name: 'Inpatient Wards (IPD)',
          lead: { des: 'Nursing Superintendent', role: 'Manager', basic: 62000, edu: 'M.Sc Nursing', gender: 'F' },
          staff: [
            { des: 'Ward In-Charge', count: cnt(3), basic: 36000, edu: 'B.Sc Nursing', shift: 'MOR', altShift: 'EVE', gender: 'F' },
            { des: 'Senior Staff Nurse', count: cnt(5), basic: 27000, edu: 'B.Sc Nursing', shift: 'MOR', altShift: 'EVE', gender: 'F' },
            { des: 'Staff Nurse (IPD)', count: cnt(10), basic: 21000, edu: 'GNM / B.Sc Nursing', shift: 'NGT', altShift: 'MOR', gender: 'F' }
          ]
        },
        {
          code: 'NUR-IC', name: 'ICU & Critical Care Nursing',
          lead: { des: 'ICU Nursing In-Charge', role: 'Manager', basic: 48000, edu: 'M.Sc Critical Care Nursing', gender: 'F' },
          staff: [
            { des: 'Senior ICU Nurse', count: cnt(4), basic: 32000, edu: 'B.Sc Nursing', shift: 'MOR', altShift: 'EVE', gender: 'F' },
            { des: 'ICU Staff Nurse', count: cnt(8), basic: 24500, edu: 'B.Sc / GNM', shift: 'NGT', altShift: 'EVE', gender: 'F' }
          ]
        },
        {
          code: 'NUR-ER', name: 'Emergency & OT Nursing',
          lead: { des: 'OT & ER Nursing In-Charge', role: 'Manager', basic: 46000, edu: 'B.Sc Nursing', gender: 'F' },
          staff: [
            { des: 'Scrub & Recovery Nurse', count: cnt(4), basic: 28000, edu: 'B.Sc Nursing', shift: 'MOR', altShift: 'EVE', gender: 'F' },
            { des: 'Emergency Staff Nurse', count: cnt(5), basic: 24000, edu: 'GNM / B.Sc Nursing', shift: 'NGT', altShift: 'EVE' }
          ]
        },
        {
          code: 'NUR-OP', name: 'OPD & Daycare Nursing',
          lead: { des: 'OPD Nursing In-Charge', role: 'Manager', basic: 42000, edu: 'B.Sc Nursing', gender: 'F' },
          staff: [
            { des: 'OPD Staff Nurse', count: cnt(5), basic: 21000, edu: 'GNM / B.Sc Nursing', shift: 'GEN', gender: 'F' },
            { des: 'Phlebotomist Nurse', count: cnt(2), basic: 19500, edu: 'GNM', shift: 'MOR', altShift: 'EVE' }
          ]
        }
      ]
    },
    {
      code: 'LAB', name: 'Diagnostics & Laboratory',
      gm: { des: 'GM - Diagnostics & Pathology', role: 'General Manager', basic: 118000, edu: 'MD (Pathology)', gender: 'M', doctor: true },
      subs: [
        {
          code: 'LAB-PA', name: 'Pathology, Biochemistry & Micro',
          lead: { des: 'Chief Pathologist', role: 'Manager', basic: 88000, edu: 'MD (Pathology)', gender: 'F', doctor: true },
          staff: [
            { des: 'Consultant Microbiologist', count: cnt(1), basic: 72000, edu: 'MD (Microbiology)', shift: 'GEN', doctor: true },
            { des: 'Lab Supervisor', count: cnt(1), basic: 34000, edu: 'M.Sc MLT', shift: 'GEN' },
            { des: 'Medical Lab Technician', count: cnt(5), basic: 22000, edu: 'BMLT / DMLT', shift: 'MOR', altShift: 'NGT' }
          ]
        },
        {
          code: 'LAB-RD', name: 'Radiology & Imaging',
          lead: { des: 'Chief Radiologist', role: 'Manager', basic: 115000, edu: 'MD (Radiology)', gender: 'M', doctor: true },
          staff: [
            { des: 'Consultant Radiologist', count: cnt(2), basic: 92000, edu: 'MD (Radiology)', shift: 'MOR', altShift: 'EVE', doctor: true },
            { des: 'CT / MRI Technician', count: cnt(3), basic: 27000, edu: 'B.Sc Radiology', shift: 'MOR', altShift: 'NGT' },
            { des: 'X-Ray & USG Technician', count: cnt(3), basic: 22000, edu: 'DRT / B.Sc Imaging', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'LAB-BB', name: 'Blood Bank',
          lead: { des: 'Blood Bank Medical Officer', role: 'Manager', basic: 68000, edu: 'MD (Immunohematology)', gender: 'M', doctor: true },
          staff: [
            { des: 'Blood Bank Technician', count: cnt(3), basic: 22000, edu: 'DMLT / BMLT', shift: 'MOR', altShift: 'NGT' },
            { des: 'Donor Counsellor', count: cnt(1), basic: 20000, edu: 'MSW', shift: 'GEN' }
          ]
        }
      ]
    },
    {
      code: 'PHM', name: 'Pharmacy & Central Stores',
      gm: { des: 'GM - Pharmacy & Supply Chain', role: 'General Manager', basic: 92000, edu: 'M.Pharm, MBA', gender: 'M' },
      subs: [
        {
          code: 'PHM-OP', name: 'IPD & OPD Pharmacy',
          lead: { des: 'Chief Pharmacist', role: 'Manager', basic: 48000, edu: 'M.Pharm', gender: 'M' },
          staff: [
            { des: 'Senior Pharmacist', count: cnt(2), basic: 28000, edu: 'B.Pharm', shift: 'MOR', altShift: 'EVE' },
            { des: 'Staff Pharmacist', count: cnt(5), basic: 21000, edu: 'B.Pharm / D.Pharm', shift: 'NGT', altShift: 'MOR' },
            { des: 'Pharmacy Assistant', count: cnt(2), basic: 16000, edu: 'D.Pharm', shift: 'EVE', altShift: 'MOR' }
          ]
        },
        {
          code: 'PHM-ST', name: 'Central Medical Stores & Purchase',
          lead: { des: 'Purchase & Stores Manager', role: 'Manager', basic: 46000, edu: 'MBA (Supply Chain)', gender: 'M' },
          staff: [
            { des: 'Store Officer', count: cnt(2), basic: 24000, edu: 'B.Com / B.Pharm', shift: 'GEN' },
            { des: 'Procurement Executive', count: cnt(2), basic: 23000, edu: 'BBA / B.Com', shift: 'GEN' }
          ]
        }
      ]
    },
    {
      code: 'HRD', name: 'Human Resources',
      gm: { des: 'General Manager - HR', role: 'HR Admin', basic: 94000, edu: 'MBA (HR)', gender: 'F' },
      subs: [
        {
          code: 'HRD-TA', name: 'Talent & HR Operations',
          lead: { des: 'HR Manager', role: 'Manager', basic: 52000, edu: 'MBA (HR)', gender: 'F' },
          staff: [
            { des: 'Recruitment Executive', count: cnt(2), basic: 26000, edu: 'MBA (HR)', shift: 'GEN' },
            { des: 'HR Generalist', count: cnt(2), basic: 24000, edu: 'PGDM (HR)', shift: 'GEN' }
          ]
        },
        {
          code: 'HRD-PY', name: 'Payroll & Compliance',
          lead: { des: 'Payroll Manager', role: 'Manager', basic: 48000, edu: 'M.Com, PGDHRM', gender: 'M' },
          staff: [
            { des: 'Payroll Executive', count: cnt(1), basic: 25000, edu: 'B.Com (Hons)', shift: 'GEN' },
            { des: 'Attendance & Roster Coordinator', count: cnt(2), basic: 21000, edu: 'BBA / B.Com', shift: 'GEN' }
          ]
        }
      ]
    },
    {
      code: 'FIN', name: 'Finance, Billing & Insurance',
      gm: { des: 'Chief Financial Officer (CFO)', role: 'Finance / Payroll Admin', basic: 132000, edu: 'CA, MBA (Finance)', gender: 'M' },
      subs: [
        {
          code: 'FIN-AC', name: 'Accounts & Finance',
          lead: { des: 'Senior Accounts Manager', role: 'Manager', basic: 64000, edu: 'CA (Inter) / M.Com', gender: 'M' },
          staff: [
            { des: 'Senior Accountant', count: cnt(2), basic: 34000, edu: 'M.Com', shift: 'GEN' },
            { des: 'Accounts Executive', count: cnt(2), basic: 23000, edu: 'B.Com (Hons)', shift: 'GEN' },
            { des: 'Cashier', count: cnt(2), basic: 19000, edu: 'B.Com', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'FIN-BL', name: 'Billing & TPA Insurance Desk',
          lead: { des: 'Billing & TPA Manager', role: 'Manager', basic: 52000, edu: 'MBA (Finance)', gender: 'M' },
          staff: [
            { des: 'Billing Supervisor', count: cnt(1), basic: 29000, edu: 'B.Com', shift: 'GEN' },
            { des: 'IPD / OPD Billing Executive', count: cnt(4), basic: 20000, edu: 'B.Com', shift: 'MOR', altShift: 'EVE' },
            { des: 'TPA Insurance Officer', count: cnt(2), basic: 24000, edu: 'MBA / B.Com', shift: 'GEN' }
          ]
        }
      ]
    },
    {
      code: 'ITB', name: 'IT & Biomedical Engineering',
      gm: { des: 'GM - IT & Biomedical', role: 'General Manager', basic: 98000, edu: 'B.Tech, MBA', gender: 'M' },
      subs: [
        {
          code: 'ITB-IT', name: 'Hospital IT & HIS Support',
          lead: { des: 'IT Manager', role: 'Manager', basic: 58000, edu: 'MCA / B.Tech (CSE)', gender: 'M' },
          staff: [
            { des: 'Systems & Network Engineer', count: cnt(2), basic: 32000, edu: 'B.Tech (IT)', shift: 'GEN' },
            { des: 'HIS Support Executive', count: cnt(2), basic: 22000, edu: 'BCA / B.Sc IT', shift: 'MOR', altShift: 'EVE' }
          ]
        },
        {
          code: 'ITB-BM', name: 'Biomedical Engineering',
          lead: { des: 'Chief Biomedical Engineer', role: 'Manager', basic: 56000, edu: 'M.Tech (Biomedical)', gender: 'M' },
          staff: [
            { des: 'Senior Biomedical Engineer', count: cnt(1), basic: 34000, edu: 'B.Tech (Biomedical)', shift: 'GEN' },
            { des: 'Biomedical Technician', count: cnt(3), basic: 21000, edu: 'Diploma Biomedical', shift: 'MOR', altShift: 'NGT' }
          ]
        }
      ]
    },
    {
      code: 'SUP', name: 'Support Services & Facilities',
      gm: { des: 'GM - Facilities & Support', role: 'General Manager', basic: 78000, edu: 'MBA (Operations)', gender: 'M' },
      subs: [
        {
          code: 'SUP-HK', name: 'Housekeeping & Infection Control',
          lead: { des: 'Housekeeping Manager', role: 'Manager', basic: 38000, edu: 'BHM / Diploma', gender: 'M' },
          staff: [
            { des: 'Infection Control Nurse', count: cnt(1), basic: 30000, edu: 'B.Sc Nursing', shift: 'GEN', gender: 'F' },
            { des: 'Housekeeping Supervisor', count: cnt(2), basic: 19000, edu: 'Higher Secondary', shift: 'MOR', altShift: 'EVE' },
            { des: 'Housekeeping Attendant', count: cnt(8), basic: 13500, edu: 'Secondary / HS', shift: 'MOR', altShift: 'NGT' }
          ]
        },
        {
          code: 'SUP-SE', name: 'Security & Fire Safety',
          lead: { des: 'Chief Security Officer', role: 'Manager', basic: 42000, edu: 'Graduate, Ex-Serviceman', gender: 'M' },
          staff: [
            { des: 'Fire Safety Officer', count: cnt(1), basic: 26000, edu: 'Diploma Fire & Safety', shift: 'GEN' },
            { des: 'Security Supervisor', count: cnt(2), basic: 19500, edu: 'Graduate', shift: 'MOR', altShift: 'NGT' },
            { des: 'Security Guard', count: cnt(6), basic: 14500, edu: 'Secondary / HS', shift: 'MOR', altShift: 'NGT' }
          ]
        },
        {
          code: 'SUP-DT', name: 'Dietary, Transport & Ward Support',
          lead: { des: 'Chief Dietitian', role: 'Manager', basic: 44000, edu: 'M.Sc (Food & Nutrition)', gender: 'F' },
          staff: [
            { des: 'Clinical Dietitian', count: cnt(2), basic: 25000, edu: 'M.Sc Nutrition', shift: 'GEN', gender: 'F' },
            { des: 'Ward Boy / Stretcher Bearer', count: cnt(6), basic: 14000, edu: 'Secondary / HS', shift: 'MOR', altShift: 'NGT', gender: 'M' },
            { des: 'Ambulance Driver', count: cnt(3), basic: 17500, edu: 'HS, Heavy Licence', shift: 'MOR', altShift: 'NGT', gender: 'M' }
          ]
        }
      ]
    }
  ];
}

function estimateHospitalPackCount(scale = 'standard') {
  const bp = _hospBlueprint(scale);
  let depts = bp.length, subs = 0, emps = 0;
  bp.forEach(d => {
    emps += 1; // GM
    d.subs.forEach(s => {
      subs += 1;
      emps += 1; // Sub-dept Lead
      s.staff.forEach(st => { emps += st.count; });
    });
  });
  return { depts, subs, emps };
}

function _buildHospitalEmp({ co, name, gender, des, role, deptId, subDeptId, mgrId, shift, basic, edu, doctor, rng, usedEmails, seqIdx }) {
  const domain = _hospEmailDomain(co);
  const parts = name.replace(/^Dr\.\s+/i, '').trim().split(/\s+/);
  const baseLocal = `${slugify(parts[0])}.${slugify(parts[parts.length - 1] || 'staff')}`;
  let email = `${doctor ? 'dr.' : ''}${baseLocal}@${domain}`.toLowerCase();
  let n = 2;
  while (usedEmails.has(email) || isGlobalIdTaken(email)) {
    email = `${doctor ? 'dr.' : ''}${baseLocal}${n}@${domain}`.toLowerCase();
    n++;
  }
  usedEmails.add(email);

  const code = generateEmpCode(co);
  const yr = 2019 + Math.floor(rng() * 7);
  const mo = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
  const dy = String(1 + Math.floor(rng() * 27)).padStart(2, '0');
  const doj = `${yr}-${mo}-${dy}`;
  const age = basic >= 90000 ? 40 + Math.floor(rng() * 16) : (basic >= 40000 ? 30 + Math.floor(rng() * 14) : 22 + Math.floor(rng() * 14));
  const dobY = Math.max(1965, 2026 - age);
  const dobM = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
  const dobD = String(1 + Math.floor(rng() * 28)).padStart(2, '0');
  const dob = `${dobY}-${dobM}-${dobD}`;
  const phonePrefix = ['98', '97', '94', '90', '91', '89', '86', '80', '70', '99'][Math.floor(rng() * 10)];
  const phoneTail = String(10000000 + Math.floor((seqIdx * 7919 + Math.floor(rng() * 89999)) % 89999999));
  const phone = `+91 ${phonePrefix}${phoneTail}`;
  const emgTail = String(10000000 + Math.floor((seqIdx * 6271 + Math.floor(rng() * 89999)) % 89999999));
  const emg = `+91 ${phonePrefix === '98' ? '94' : '98'}${emgTail}`;
  const [bankName, ifsc] = _hospPick(_HOSP_BANKS, rng);
  const acct = String(300000000000 + Math.floor(rng() * 699999999999));
  const panL = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pan = `${panL[seqIdx % 24]}${panL[(seqIdx * 3) % 24]}${panL[(seqIdx * 7) % 24]}P${panL[Math.floor(rng() * 24)]}${String(1000 + (seqIdx * 137) % 8999)}${panL[(seqIdx * 11) % 24]}`;
  const uan = `10${String(1000000000 + Math.floor(rng() * 8999999999)).slice(0, 10)}`;
  const sal = _hospSalary(basic, co, doctor);
  const city = _hospCity(co);
  const area = _hospPick(_HOSP_AREAS, rng);
  const rel = _hospPick(_HOSP_RELATIONS, rng);
  const nomName = `${_hospPick(gender === 'M' ? _HOSP_FIRST_F : _HOSP_FIRST_M, rng)} ${parts[parts.length - 1] || ''}`.trim();
  const prev = _hospPick(_HOSP_PREV_EMP, rng);
  const pemail = `${baseLocal}${10 + (seqIdx % 89)}@gmail.com`;
  const confirmDate = yr < 2026 ? `${yr}-${String(Math.min(12, Number(mo) + 6)).padStart(2, '0')}-${dy}` : '';

  return {
    id: uid('e'),
    code,
    name,
    email,
    pemail,
    phone,
    emg,
    gender,
    dob,
    doj,
    confirmDate,
    status: 'Active',
    employmentType: 'Full-Time',
    workLocation: `${city} Main Campus`,
    noticePeriodDays: role === 'Employee' ? 30 : 60,
    bloodGroup: _hospPick(_HOSP_BG, rng),
    deptId,
    subDeptId,
    mgrId,
    des,
    role,
    shiftId: shift?.id || '',
    wo: [...(shift?.wo || [0])],
    bankName,
    bank: acct,
    ifsc,
    pan,
    uan,
    esicNo: sal.esicEnabled ? `41${String(10000000 + seqIdx * 313).slice(0, 8)}` : '',
    addr: `${12 + (seqIdx % 180)}, ${area}, ${city}`,
    nominee: `${nomName} (${rel})`,
    education: edu,
    prevEmployer: prev,
    pwHash: hashPw(co.settings?.defaultPw || DEFAULT_TEMP_PW),
    mustChangePw: !!co.settings?.forcePwChange,
    banned: false,
    banReason: '',
    frozen: false,
    freezeReason: '',
    moduleOverrides: {},
    permOverrides: {},
    restrictions: {},
    salary: sal,
    bonus: {},
    customEarn: {},
    customDed: {},
    hist: [{ d: doj, t: 'Joined', n: `Joined ${co.name} as ${des}` }]
  };
}

function _applyHospitalHierarchy(co, scale = 'standard') {
  if (!co) return null;
  const bp = _hospBlueprint(scale);
  const rng = _hospRng(20270101 + co.name.length * 97 + (scale === 'full' ? 991 : 0));
  const usedEmails = new Set((co.emps || []).map(e => String(e.email || '').toLowerCase()));
  const usedNames = new Set((co.emps || []).map(e => String(e.name || '').trim().toLowerCase()));
  let seqIdx = (co.emps || []).length + 1;

  const uniqueName = (preferGender, doctor = false) => {
    for (let tries = 0; tries < 200; tries++) {
      const g = preferGender || (rng() < 0.5 ? 'M' : 'F');
      const fn = _hospPick(g === 'M' ? _HOSP_FIRST_M : _HOSP_FIRST_F, rng);
      const ln = _hospPick(_HOSP_LAST, rng);
      const full = `${doctor ? 'Dr. ' : ''}${fn} ${ln}`;
      if (!usedNames.has(full.toLowerCase())) {
        usedNames.add(full.toLowerCase());
        return { name: full, gender: g };
      }
    }
    const g = preferGender || 'M';
    const full = `${doctor ? 'Dr. ' : ''}${_hospPick(_HOSP_FIRST_M, rng)} ${_hospPick(_HOSP_LAST, rng)} ${seqIdx}`;
    usedNames.add(full.toLowerCase());
    return { name: full, gender: g };
  };

  // Reuse existing Managing Director / Upper Authority if present
  let mdEmp = (co.emps || []).find(e =>
    e.status !== 'Exited' &&
    (e.role === 'Upper Authority' || /\b(managing director|m\.?d\.?)\b/i.test(e.des || ''))
  );
  let createdCount = 0;
  let deptCreated = 0;
  let subCreated = 0;

  if (!mdEmp) {
    const admDept = co.depts.find(d => !d.archived && /admin|management/i.test(d.name));
    const pick = uniqueName('M', false);
    mdEmp = _buildHospitalEmp({
      co, name: pick.name, gender: 'M',
      des: 'Managing Director', role: 'Upper Authority',
      deptId: admDept?.id || '', subDeptId: '', mgrId: '',
      shift: _hospShiftFor(co.shifts, 'GEN'),
      basic: 280000, edu: 'MBBS, MHA', doctor: false,
      rng, usedEmails, seqIdx: seqIdx++
    });
    co.emps.push(mdEmp);
    ensureEmpBalances(co, mdEmp.id);
    createdCount++;
  }

  bp.forEach(dSpec => {
    // Reuse existing department if code or name matches
    let dept = (co.depts || []).find(d =>
      !d.archived && (
        String(d.code || '').toUpperCase() === dSpec.code ||
        String(d.name || '').trim().toLowerCase() === dSpec.name.toLowerCase() ||
        (dSpec.code === 'ADM' && String(d.name || '').trim().toLowerCase() === 'administration')
      )
    );
    if (!dept) {
      dept = { id: uid('d'), code: dSpec.code, name: dSpec.name, gmId: '', reportsToId: mdEmp.id, archived: false, subs: [] };
      co.depts.push(dept);
      deptCreated++;
    } else if (!dept.reportsToId) {
      dept.reportsToId = mdEmp.id;
    }
    dept.subs = Array.isArray(dept.subs) ? dept.subs : [];

    // Department GM (reuse if already assigned and active)
    let gmEmp = dept.gmId ? getEmp(co, dept.gmId) : null;
    if (!gmEmp || gmEmp.status === 'Exited') {
      const gmPick = uniqueName(dSpec.gm.gender, !!dSpec.gm.doctor);
      gmEmp = _buildHospitalEmp({
        co, name: gmPick.name, gender: gmPick.gender,
        des: dSpec.gm.des, role: dSpec.gm.role,
        deptId: dept.id, subDeptId: '', mgrId: mdEmp.id,
        shift: _hospShiftFor(co.shifts, 'GEN'),
        basic: dSpec.gm.basic, edu: dSpec.gm.edu, doctor: !!dSpec.gm.doctor,
        rng, usedEmails, seqIdx: seqIdx++
      });
      co.emps.push(gmEmp);
      ensureEmpBalances(co, gmEmp.id);
      dept.gmId = gmEmp.id;
      createdCount++;
    }

    // Sub-departments & teams
    dSpec.subs.forEach(sSpec => {
      let sub = dept.subs.find(x =>
        String(x.code || '').toUpperCase() === sSpec.code ||
        String(x.name || '').trim().toLowerCase() === sSpec.name.toLowerCase()
      );
      if (!sub) {
        sub = { id: uid('sd'), code: sSpec.code, name: sSpec.name, leadId: '' };
        dept.subs.push(sub);
        subCreated++;
      }

      // Sub-dept Lead / Reporting Manager (reports to Dept GM)
      let leadEmp = sub.leadId ? getEmp(co, sub.leadId) : null;
      if (!leadEmp || leadEmp.status === 'Exited') {
        const ldPick = uniqueName(sSpec.lead.gender, !!sSpec.lead.doctor);
        leadEmp = _buildHospitalEmp({
          co, name: ldPick.name, gender: ldPick.gender,
          des: sSpec.lead.des, role: sSpec.lead.role,
          deptId: dept.id, subDeptId: sub.id, mgrId: gmEmp.id,
          shift: _hospShiftFor(co.shifts, 'GEN'),
          basic: sSpec.lead.basic, edu: sSpec.lead.edu, doctor: !!sSpec.lead.doctor,
          rng, usedEmails, seqIdx: seqIdx++
        });
        co.emps.push(leadEmp);
        ensureEmpBalances(co, leadEmp.id);
        sub.leadId = leadEmp.id;
        createdCount++;
      }

      if (!mdEmp.deptId && dSpec.code === 'ADM') mdEmp.deptId = dept.id;

      // Staff reporting to Sub-dept Lead / Reporting Manager
      sSpec.staff.forEach(stSpec => {
        for (let i = 0; i < stSpec.count; i++) {
          const shCode = (stSpec.altShift && i % 2 === 1) ? stSpec.altShift : (stSpec.shift || 'GEN');
          const sh = _hospShiftFor(co.shifts, shCode);
          const pick = uniqueName(stSpec.gender || null, !!stSpec.doctor);
          const emp = _buildHospitalEmp({
            co, name: pick.name, gender: pick.gender,
            des: stSpec.des, role: 'Employee',
            deptId: dept.id, subDeptId: sub.id, mgrId: leadEmp.id,
            shift: sh,
            basic: stSpec.basic + Math.round((rng() * 0.14 - 0.04) * stSpec.basic / 500) * 500,
            edu: stSpec.edu, doctor: !!stSpec.doctor,
            rng, usedEmails, seqIdx: seqIdx++
          });
          co.emps.push(emp);
          ensureEmpBalances(co, emp.id);
          createdCount++;
        }
      });
    });
  });

  if (co.subscription && (Number(co.subscription.maxEmployees) || 0) < co.emps.length) {
    co.subscription.maxEmployees = Math.max(600, Math.ceil(co.emps.length / 100) * 100);
  }

  return { createdCount, deptCreated, subCreated, totalEmps: co.emps.length, mdName: mdEmp.name, domain: _hospEmailDomain(co) };
}

function _repairLocalHospitalHierarchy(co) {
  if (!co || !Array.isArray(co.depts) || !Array.isArray(co.emps)) return false;
  let changed = false;

  const mdEmp = co.emps.find(e =>
    e.status !== 'Exited' &&
    (e.role === 'Upper Authority' || /\b(managing director|m\.?d\.?)\b/i.test(e.des || ''))
  );
  const activeDepts = () => co.depts.filter(d => !d.archived);

  // Helper to move all employees & subs from a duplicate legacy dept into a target dept/sub
  const mergeDeptInto = (srcCodeOrRe, targetFinder, targetSubCode) => {
    const target = activeDepts().find(targetFinder);
    if (!target) return;
    target.subs = Array.isArray(target.subs) ? target.subs : [];
    const targetSub = target.subs.find(s => String(s.code || '').toUpperCase() === targetSubCode) || target.subs[0] || null;
    const dupes = activeDepts().filter(d => d.id !== target.id && srcCodeOrRe(d));
    dupes.forEach(src => {
      const srcEmps = co.emps.filter(e => e.deptId === src.id);
      srcEmps.forEach(e => {
        e.deptId = target.id;
        if (targetSub && e.id !== target.gmId && e.id !== mdEmp?.id) {
          e.subDeptId = targetSub.id;
          if (!e.mgrId || e.mgrId === src.gmId) {
            e.mgrId = targetSub.leadId || target.gmId || mdEmp?.id || '';
          }
        }
        changed = true;
      });
      // Preserve any populated sub-departments from src if they actually have staff
      (src.subs || []).forEach(sd => {
        const hasStaff = co.emps.some(e => e.status !== 'Exited' && e.subDeptId === sd.id);
        if (hasStaff && !target.subs.some(x => x.id === sd.id)) {
          target.subs.push(sd);
          changed = true;
        }
      });
      // Remove empty duplicate legacy department
      co.depts = co.depts.filter(d => d.id !== src.id);
      changed = true;
    });
  };

  // 1. Merge legacy blank "Operations" (OPER) into Administration & Operations (ADM / AOD -> ADM-OP)
  mergeDeptInto(
    d => (String(d.code || '').toUpperCase() === 'OPER' || /^operations$/i.test(String(d.name || '').trim())),
    d => (['ADM', 'AOD'].includes(String(d.code || '').toUpperCase()) || /^administration\b/i.test(String(d.name || '').trim())),
    'ADM-OP'
  );

  // 2. Merge legacy "Finance & Accounts" (FINA) into Finance, Billing & Insurance (FIN -> FIN-AC)
  mergeDeptInto(
    d => (String(d.code || '').toUpperCase() === 'FINA' || /^finance\s*&\s*accounts$/i.test(String(d.name || '').trim())),
    d => (String(d.code || '').toUpperCase() === 'FIN' || /finance.*billing/i.test(String(d.name || '').trim())),
    'FIN-AC'
  );

  // 3. Remove empty duplicate sub-departments (like 0-staff GAOD "General Administration" when real sub-depts exist)
  activeDepts().forEach(d => {
    d.subs = Array.isArray(d.subs) ? d.subs : [];
    if (d.subs.length > 1) {
      const before = d.subs.length;
      d.subs = d.subs.filter(sd => {
        const hasStaff = co.emps.some(e => e.status !== 'Exited' && e.deptId === d.id && e.subDeptId === sd.id);
        const isEmptyLegacy = !hasStaff && (/^GAOD$/i.test(sd.code || '') || /^general administration$/i.test(String(sd.name || '').trim()));
        return !isEmptyLegacy;
      });
      if (d.subs.length !== before) changed = true;
    }
  });

  // 4. Remove any remaining completely empty orphan departments with 0 staff & 0 sub-departments
  activeDepts().forEach(d => {
    const cnt = co.emps.filter(e => e.status !== 'Exited' && e.deptId === d.id).length;
    if (cnt === 0 && (!d.subs || d.subs.length === 0) && activeDepts().length > 1) {
      co.depts = co.depts.filter(x => x.id !== d.id);
      changed = true;
    }
  });

  // 5. Ensure every department reports to MD and has a valid active GM; every sub-dept has a valid Lead
  const rank = e => {
    if (e.role === 'Upper Authority') return 0;
    if (e.role === 'General Manager') return 1;
    if (['HR Admin', 'Finance / Payroll Admin', 'Company Admin'].includes(e.role)) return 2;
    if (e.role === 'Manager') return 3;
    return 4;
  };
  activeDepts().forEach(d => {
    if (mdEmp && (!d.reportsToId || !getEmp(co, d.reportsToId))) {
      d.reportsToId = mdEmp.id;
      changed = true;
    }
    const dEmps = co.emps.filter(e => e.status !== 'Exited' && e.deptId === d.id && e.id !== mdEmp?.id);
    if ((!d.gmId || !getEmp(co, d.gmId)) && dEmps.length) {
      const pickGm = dEmps.slice().sort((a, b) => rank(a) - rank(b))[0];
      d.gmId = pickGm.id;
      changed = true;
    }
    const gmEmp = d.gmId ? getEmp(co, d.gmId) : null;
    if (gmEmp && mdEmp && gmEmp.id !== mdEmp.id && (!gmEmp.mgrId || !getEmp(co, gmEmp.mgrId))) {
      gmEmp.mgrId = mdEmp.id;
      changed = true;
    }
    (d.subs || []).forEach(sd => {
      const sEmps = co.emps.filter(e => e.status !== 'Exited' && e.deptId === d.id && e.subDeptId === sd.id);
      if ((!sd.leadId || !getEmp(co, sd.leadId)) && sEmps.length) {
        sd.leadId = sEmps.slice().sort((a, b) => rank(a) - rank(b))[0].id;
        changed = true;
      }
      const leadEmp = sd.leadId ? getEmp(co, sd.leadId) : null;
      if (leadEmp && gmEmp && leadEmp.id !== gmEmp.id && (!leadEmp.mgrId || !getEmp(co, leadEmp.mgrId))) {
        leadEmp.mgrId = gmEmp.id;
        changed = true;
      }
      // Make sure staff in sub-dept have a valid reporting manager
      sEmps.forEach(e => {
        if (e.id !== mdEmp?.id && e.id !== gmEmp?.id && e.id !== leadEmp?.id && (!e.mgrId || !getEmp(co, e.mgrId))) {
          e.mgrId = leadEmp?.id || gmEmp?.id || mdEmp?.id || '';
          changed = true;
        }
      });
    });
  });

  return changed;
}

/* Runs automatically once (no UI button) strictly for the existing local Nibedita hospital company */
function autoLoadLocalHospitalHierarchy(co) {
  if (!co) return;
  const nm = String(co.name || '');
  const dm = String(co.domain || '');
  const isHospitalTarget = /\bnibedita\b/i.test(nm) || /\bnibedita\b/i.test(dm);
  if (!isHospitalTarget) return;

  if (!co.hospitalHierarchyLoaded) {
    if ((co.emps || []).length < 60) {
      const res = _applyHospitalHierarchy(co, 'standard');
      if (res && Array.isArray(co.audit)) {
        co.audit.unshift({
          id: uid('ca'),
          t: typeof nowStamp === 'function' ? nowStamp() : todayLocal(),
          by: 'System',
          role: 'System',
          action: 'Organization Hierarchy Ready',
          detail: `${res.createdCount} staff added across ${res.deptCreated} new dept(s) and ${res.subCreated} new sub-dept(s) under ${res.mdName}`
        });
      }
    }
    co.hospitalHierarchyLoaded = true;
  }

  if ((Number(co.hospitalHierarchyRev) || 0) < 2) {
    const fixed = _repairLocalHospitalHierarchy(co);
    co.hospitalHierarchyRev = 2;
    if (fixed && Array.isArray(co.audit)) {
      co.audit.unshift({
        id: uid('ca'),
        t: typeof nowStamp === 'function' ? nowStamp() : todayLocal(),
        by: 'System',
        role: 'System',
        action: 'Hierarchy Assignments Cleaned',
        detail: 'Merged empty duplicate departments and verified GM, Lead & reporting assignments'
      });
    }
  }
}
