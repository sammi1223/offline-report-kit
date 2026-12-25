const {test, describe} = require("node:test");
const assert = require("node:assert/strict");
const {JSDOM, VirtualConsole} = require("jsdom");
const path = require("node:path");
const fs = require("node:fs");

const dashboards = ["plane", "langfuse", "zulip", "formbricks"];

test("the launcher links to every report and each report links back", () => {
    const launcher = new JSDOM(fs.readFileSync(path.join(__dirname, "index.html"), "utf8"));
    const links = Array.from(launcher.window.document.links, a => a.getAttribute("href"));
    assert.deepEqual(links, dashboards.map(name => name + ".html"));
    for (const file of links) {
        const report = new JSDOM(fs.readFileSync(path.join(__dirname, file), "utf8"));
        assert.ok(report.window.document.querySelector('a[href="index.html"]'));
    }
});

function reportSuite(name, customTests) {
    const html = fs.readFileSync(path.join(__dirname, name + ".html"), "utf8");

    function openReport(t) {
        const errors = [];
        const virtualConsole = new VirtualConsole();
        virtualConsole.on("jsdomError", error => errors.push(error.message));
        const {window} = new JSDOM(html, {runScripts:"dangerously", virtualConsole});
        t.after(() => {
            window.close();
            assert.deepEqual(errors, []);
        });
        return window.document;
    }
    async function load(page, data) {
        const input = page.querySelector("#file");
        const text = typeof data === "string" ? data : JSON.stringify(data);
        const file = {size: Buffer.byteLength(text), text: async () => text};
        Object.defineProperty(input, "files", {value:[file], configurable:true});
        await input.onchange({target:input});
    }
    async function importValid(page, data) {
        await load(page, data);
        assert.equal(page.querySelector("#notice").textContent, "");
        assert.match(page.querySelector("#source").textContent, /Imported file/);
    }
    function change(page, selector, value) {
        const field = page.querySelector(selector);
        field.value = value;
        field.dispatchEvent(new page.defaultView.Event("change"));
    }
    const cards = page => Array.from(page.querySelectorAll("article b"), x => x.textContent);
    const cells = page => Array.from(page.querySelectorAll("td"), x => x.textContent);

    test("sample data, search, filtered export and reset", async t => {
        const page = openReport(t);
        const first = cells(page)[0];
        assert.ok(first);
        const field = page.querySelector("#filter");
        field.value = "impossible-match";
        field.oninput();
        assert.equal(cells(page).length, 0);
        assert.ok(page.querySelector("#save").disabled);
        field.value = first;
        field.oninput();
        const win = page.defaultView;
        let downloaded;
        win.Blob = Blob;
        win.URL.createObjectURL = blob => { downloaded = blob; return "blob:test"; };
        win.URL.revokeObjectURL = () => {};
        win.HTMLAnchorElement.prototype.click = function () { assert.match(this.download, /\.json$/); };
        page.querySelector("#save").click();
        const rows = JSON.parse(await downloaded.text());
        assert.equal(rows.length, page.querySelectorAll("tbody tr").length);
        assert.equal(String(Object.values(rows[0])[0]), first);
        page.querySelector("#demo").click();
        assert.equal(field.value, "");
    });
    test("invalid inputs do not overwrite the current report", async t => {
        const page = openReport(t);
        const prior = cells(page);
        for (const [data, warning] of [["{", /Invalid JSON/], [[], /non-empty/], [[{}], /record 1/]]) {
            await load(page, data);
            assert.match(page.querySelector("#notice").textContent, warning);
            assert.deepEqual(cells(page), prior);
        }
    });
    test("a slow file read cannot replace a newer sample selection", async t => {
        const page = openReport(t);
        const input = page.querySelector("#file");
        const pending = input.onchange({target: {files:[{size:2, text: async () => "[]"}]}});
        page.querySelector("#demo").click();
        await pending;
        assert.equal(page.querySelector("#notice").textContent, "");
        assert.match(page.querySelector("#source").textContent, /Synthetic/);
    });
    customTests({openReport, load, importValid, change, cards, cells});
}

describe("plane", () => reportSuite("plane", ({openReport, load, importValid, change, cards, cells}) => {
    const task = {id:"1", name:"<img src=x>", state:{group:"started"}, target_date:"2028-02-29"};
    test("leap day and seven-day window exclude closed and archived tasks", async t => {
        const page = openReport(t);
        await importValid(page, {results:[task, {...task,id:"2",target_date:"2028-03-08"},
            {...task,id:"3",target_date:null}, {...task,id:"4",state:{group:"cancelled"}},
            {...task,id:"5",completed_at:"2028-01-01"}, {...task,id:"6",archived_at:"2027-01-01"}]});
        change(page,"#asof","2028-03-01");
        assert.deepEqual(cards(page), ["1","1","1"]);
        assert.ok((cells(page)).includes("1d late"));
        assert.equal(page.querySelectorAll("img").length,0);
    });
    test("rejects impossible dates and overlapping pages", async t => {
        const page = openReport(t);
        await load(page,[{...task,target_date:"2027-02-29"}]);
        assert.match(page.querySelector("#notice").textContent, /record 1/);
        await load(page,[task,task]);
        assert.match(page.querySelector("#notice").textContent, /Duplicate ID/);
    });
}));

describe("langfuse", () => reportSuite("langfuse", ({openReport, load, importValid, change, cards, cells}) => {
    const trace = {id:"a", name:"answer", release:"a", latency:1, totalCost:0};
    test("distinguishes an exact 10% rise from a cost regression off zero", async t => {
        const page = openReport(t);
        await importValid(page,{data:[trace, {...trace,id:"b",release:"b",latency:1.1,totalCost:1}]});
        assert.deepEqual(cells(page), ["answer","1 → 1","+10.0%","From zero","Check"]);
        change(page,"#before","b");
        assert.equal(page.querySelector("#after").value,"a");
        assert.deepEqual(cards(page),["1","0","0"]);
    });
    test("nearest rank ignores one outlier in twenty and reports missing cost", async t => {
        const page = openReport(t);
        const next = Array.from({length:20},(_,i) => ({...trace,id:String(i),release:"b",latency:i ? 1 : 100,totalCost:null}));
        await importValid(page,[trace,...next]);
        assert.deepEqual(cells(page),["answer","1 → 20","0.0%","Missing","Partial"]);
        await load(page,[trace]);
        assert.match(page.querySelector("#notice").textContent, /at least two/);
        await load(page,[trace,trace]);
        assert.match(page.querySelector("#notice").textContent, /Duplicate ID/);
    });
}));

describe("zulip", () => reportSuite("zulip", ({openReport, load, importValid, change, cards, cells}) => {
    const message = {id:1, subject:"Help",type:"stream",display_recipient:"Ops",sender_id:2,
        stream_id:1, timestamp:3600, flags:["read"],content:"secret"};
    test("isolates streams and omits direct messages, sender IDs and body text", async t => {
        const page = openReport(t);
        await importValid(page,{messages:[message,{...message,id:2,subject:"HELP",flags:[]},
            {...message,id:3,stream_id:2,display_recipient:"Sales"},{id:4,type:"private",content:"secret"}]});
        assert.deepEqual(cards(page),["2","3","1"]);
        change(page,"#mode","unread");
        assert.deepEqual(cells(page),["HELP","Ops","2","1","1970-01-01 01:00","1"]);
        assert.ok(!(page.querySelector("tbody").textContent).includes("secret"));
    });
    test("handles unnamed topics, pagination and duplicate IDs", async t => {
        const page = openReport(t);
        const rows = Array.from({length:51},(_,i) => ({...message,id:i+1,subject:i ? String(i) : ""}));
        await importValid(page, rows);
        assert.equal(page.querySelectorAll("tbody tr").length,50);
        page.querySelector("#more").click();
        assert.ok((cells(page)).includes("(no topic)"));
        await load(page,[message,message]);
        assert.match(page.querySelector("#notice").textContent, /Duplicate ID/);
    });
}));

describe("formbricks", () => reportSuite("formbricks", ({openReport, load, importValid, change, cards, cells}) => {
    const response = {id:"1",surveyId:"A",finished:false,data:{q1:false,q2:0}};
    test("counts saved false and zero and filters by survey without exposing answers", async t => {
        const page = openReport(t);
        await importValid(page,{data:[response,{...response,id:"2",data:{}},
            {...response,id:"3",surveyId:"B",finished:true,data:{email:"secret"}}]});
        assert.deepEqual(cards(page),["3","33.3%","2"]);
        assert.ok((cells(page)).includes("50.0%"));
        change(page,"#survey","B");
        assert.deepEqual(cells(page),["1","1","1","0","—"]);
        assert.ok(!(page.querySelector("tbody").textContent).includes("secret"));
    });
    test("rejects duplicate IDs and ambiguous completion status", async t => {
        const page = openReport(t);
        await load(page,[response,response]);
        assert.match(page.querySelector("#notice").textContent, /Duplicate ID/);
        await load(page,[{...response,finished:"false"}]);
        assert.match(page.querySelector("#notice").textContent, /record 1/);
    });
}));
