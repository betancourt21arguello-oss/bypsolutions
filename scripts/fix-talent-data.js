import { readFileSync, writeFileSync } from "fs";

const filePaths = ["public/talent.html", "dist/track/talent.html"];

// The exact minified code that queries public_talent_bench and falls back to mock data (eg)
const searchStr = `F.useEffect(()=>{(async()=>{m(!0);try{const{data:V,error:J}=await rc.from("public_talent_bench").select("*").order("full_name",{ascending:!0});J||!V||V.length===0?g(eg):g(V)}catch{g(eg)}finally{m(!1)}})()},[])`;

// Replacement: query the real "candidates" table, map fields to what the UI expects,
// filter to only show approved/active candidates, and do NOT fall back to mock data.
const replaceStr = `F.useEffect(()=>{(async()=>{m(!0);try{const{data:V,error:J}=await rc.from("candidates").select("*").in("status",["approved","active","available","published"]).order("full_name",{ascending:!0});if(J||!V||V.length===0){g([])}else{g(V.map(function(c){return{id:c.id,full_name:c.full_name,role_type:c.role_type,summary:c.summary,photo_url:c.photo_url||"",skills:Array.isArray(c.tools)?c.tools:[],tags:[],availability_status:(c.availability&&c.availability.status)||"available",available_within_48h:!!(c.availability&&c.availability.available_within_48h),category_id:c.category_id,experience:Array.isArray(c.experience)?c.experience:[],education:Array.isArray(c.education)?c.education:[],media_intro_url:c.media_intro_url,media_type:c.media_type}}))}}catch{g([])}finally{m(!1)}})()},[])`;

for (const filePath of filePaths) {
  let content;
  try {
    content = readFileSync(filePath, "utf8");
  } catch (e) {
    console.warn(`SKIP: ${filePath} not found`);
    continue;
  }
  if (!content.includes(searchStr)) {
    console.warn(`SKIP: ${filePath} - target code section not found`);
    continue;
  }
  content = content.replace(searchStr, replaceStr);
  writeFileSync(filePath, content, "utf8");
  console.log(`SUCCESS: ${filePath} updated to fetch from candidates table`);
}
