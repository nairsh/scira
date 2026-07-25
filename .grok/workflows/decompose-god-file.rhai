let meta = #{
    name: "decompose-god-file",
    description: "Decompose a large god file into focused modules, verify with tsc, and report results",
    when_to_use: "When a single TS/TSX file is too large to maintain and needs a pure structural split",
    phases: [
        #{ title: "Analyze", detail: "Map exports, concerns, and importers" },
        #{ title: "Split", detail: "Extract focused modules with named exports" },
        #{ title: "Verify", detail: "Typecheck and spot-check behavior preservation" },
    ],
};

let plan_schema = #{
    "type": "object",
    "required": ["summary", "modules"],
    "properties": #{
        "summary": #{ "type": "string" },
        "modules": #{
            "type": "array",
            "maxItems": 20,
            "items": #{
                "type": "object",
                "required": ["path", "responsibility"],
                "properties": #{
                    "path": #{ "type": "string" },
                    "responsibility": #{ "type": "string" },
                },
            },
        },
        "keep_in_source": #{ "type": "string" },
    },
};

let result_schema = #{
    "type": "object",
    "required": ["success", "source_lines_before", "source_lines_after", "notes"],
    "properties": #{
        "success": #{ "type": "boolean" },
        "source_lines_before": #{ "type": "number" },
        "source_lines_after": #{ "type": "number" },
        "new_files": #{ "type": "array", "items": #{ "type": "string" } },
        "notes": #{ "type": "string" },
        "tsc_passed": #{ "type": "boolean" },
    },
};

let target = if args == () { () } else { args.target };
if target == () {
    pause("verification", "Pass args.target — path to the god file (e.g. components/ui/form-component.tsx)");
}

let out_dir = if args == () { () } else { args.out_dir };
let out_hint = if out_dir == () {
    "Choose a nearby directory that matches existing project structure (e.g. components/chat-input/)."
} else {
    "Write new modules under: " + out_dir
};

phase("Analyze");
let analyze_prompt = "";
analyze_prompt += "Analyze the god file at: " + target + "\n";
analyze_prompt += "Use read_file, grep, and shell (wc -l) — do not invent structure from memory.\n";
analyze_prompt += "Map: exports, major components/hooks/sections, line ranges, and all importers across the codebase.\n";
analyze_prompt += out_hint + "\n";
analyze_prompt += "Propose a pure-refactor split plan. Each module must have a single clear responsibility.\n";
analyze_prompt += "Use named exports (not default) for new modules. Preserve existing public export surface for importers.\n";
analyze_prompt += "Shared types/utils go into nearby types.ts or utils.ts.\n";
analyze_prompt += "Return modules as {path, responsibility} and keep_in_source for what remains in the original file.";

let plan = agent(analyze_prompt, #{
    label: "analyze",
    capability_mode: "read-only",
    output_schema: plan_schema,
});

if plan == () || !plan.success || plan.output == () {
    complete(#{ summary: "Analyze failed", success: false });
}

log("Plan: " + plan.output.summary);
let modules_json = json_encode(plan.output.modules);

phase("Split");
let split_prompt = "";
split_prompt += "Execute a PURE REFACTOR of " + target + ".\n";
split_prompt += "Plan modules (JSON):\n" + modules_json + "\n";
split_prompt += "Keep in source: " + plan.output.keep_in_source + "\n";
split_prompt += "Rules:\n";
split_prompt += "1. No logic changes — only move code into focused modules.\n";
split_prompt += "2. Named exports for all new files.\n";
split_prompt += "3. Update imports across the codebase that reference old locations.\n";
split_prompt += "4. Match existing code style (quotes, paths, patterns).\n";
split_prompt += "5. After edits, run: npx tsc --noEmit --skipLibCheck and fix any type errors.\n";
split_prompt += "6. Report source_lines_before/after, new_files, tsc_passed, notes.\n";
split_prompt += "Work in the existing workspace. Read before write. Do not commit.";

let split = agent(split_prompt, #{
    label: "split",
    capability_mode: "all",
    output_schema: result_schema,
});

if split == () || !split.success || split.output == () {
    complete(#{ summary: "Split failed", success: false, plan: plan.output });
}

phase("Verify");
let verify_prompt = "";
verify_prompt += "Verify the pure refactor of " + target + ".\n";
verify_prompt += "1. Run: npx tsc --noEmit --skipLibCheck — must exit 0.\n";
verify_prompt += "2. Confirm named exports on new modules and that public importers still resolve.\n";
verify_prompt += "3. Spot-check that critical behaviors (gates, dialogs, handlers) were not dropped.\n";
verify_prompt += "4. Report success, line counts, tsc_passed, and notes. Fix issues if tsc fails.\n";
verify_prompt += "Split report notes: " + split.output.notes;

let verify = agent(verify_prompt, #{
    label: "verify",
    capability_mode: "all",
    output_schema: result_schema,
});

let ok = verify != () && verify.success && verify.output != () && verify.output.success == true && verify.output.tsc_passed == true;
let report = "";
report += "# Decompose god file\n\n";
report += "Target: `" + target + "`\n\n";
report += "Plan: " + plan.output.summary + "\n\n";
if split.output != () {
    report += "Split: " + split.output.source_lines_before.to_string() + " → " + split.output.source_lines_after.to_string() + " lines\n";
    report += "Notes: " + split.output.notes + "\n\n";
}
if verify != () && verify.output != () {
    report += "Verify tsc_passed: " + verify.output.tsc_passed.to_string() + "\n";
    report += "Verify notes: " + verify.output.notes + "\n";
}

let path = write_scratch_file("decompose-report.md", report);
complete(#{
    summary: if ok { "Decompose succeeded" } else { "Decompose finished with issues — see report" },
    success: ok,
    path: path,
    plan: plan.output,
    split: split.output,
    verify: if verify != () && verify.output != () { verify.output } else { () },
});
