// Module-independent, read-only export from an already analyzed Ghidra program.
// @category Bookworm.FullGame
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.address.*;
import ghidra.program.model.listing.*;
import ghidra.program.model.mem.*;
import ghidra.program.model.symbol.*;
import ghidra.program.model.pcode.*;
import ghidra.program.model.data.StringDataInstance;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;

public class ExportAuditedModule extends GhidraScript {
    private Path out;
    private String moduleId, digest;
    private static String cell(Object value) {
        return String.valueOf(value).replace("\t", " ").replace("\r", " ").replace("\n", " ");
    }
    private static String quote(String value) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : value.toCharArray()) {
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default: if (c < 32) b.append(String.format("\\u%04x", (int)c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }
    private PrintWriter writer(String name) throws IOException {
        return new PrintWriter(Files.newBufferedWriter(out.resolve(name), StandardCharsets.UTF_8,
                StandardOpenOption.CREATE_NEW));
    }
    private static String ranges(AddressSetView set) {
        StringJoiner join = new StringJoiner(";");
        for (AddressRange r : set) join.add(r.getMinAddress() + "-" + r.getMaxAddress());
        return join.toString();
    }
    private static String bytes(Instruction instruction) throws Exception {
        StringBuilder result = new StringBuilder();
        for (byte value : instruction.getBytes()) result.append(String.format("%02x", value & 255));
        return result.toString();
    }
    private String memoryDigest(MemoryBlock block) throws Exception {
        if (!block.isInitialized()) return "";
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[65536]; long offset = 0;
        while (offset < block.getSize()) {
            monitor.checkCancelled();
            int count = (int)Math.min(buffer.length, block.getSize() - offset);
            int read = currentProgram.getMemory().getBytes(block.getStart().add(offset), buffer, 0, count);
            if (read != count) throw new IOException("Short initialized-memory read");
            hash.update(buffer, 0, count); offset += count;
        }
        StringBuilder result = new StringBuilder();
        for (byte value : hash.digest()) result.append(String.format("%02x", value & 255));
        return result.toString();
    }
    private void rangeFile(String name, AddressSetView set, String note) throws IOException {
        try (PrintWriter w = writer(name)) {
            w.println("start\tend_inclusive\tlength\tnote");
            for (AddressRange r : set) w.println(r.getMinAddress() + "\t" + r.getMaxAddress() + "\t" + r.getLength() + "\t" + note);
        }
    }
    private void assembly(Function function, String relative) throws Exception {
        try (PrintWriter w = writer(relative)) {
            w.println("; module=" + cell(moduleId) + " sha256=" + digest);
            w.println("; " + function.getEntryPoint() + " " + cell(function.getName(true)));
            InstructionIterator it = currentProgram.getListing().getInstructions(function.getBody(), true);
            while (it.hasNext()) {
                monitor.checkCancelled();
                Instruction instruction = it.next();
                w.println(instruction.getAddress() + "\t" + bytes(instruction) + "\t" + cell(instruction));
            }
        }
    }
    @Override public void run() throws Exception {
        String[] args = getScriptArgs();
        if (args.length != 5) throw new IllegalArgumentException(
            "ExportAuditedModule.java NEW_OUTPUT_DIRECTORY MODULE_ID EXPECTED_SHA256 FIRST_SECONDS RETRY_SECONDS");
        out = Paths.get(args[0]); moduleId = args[1]; digest = args[2].toLowerCase(Locale.ROOT);
        int firstSeconds = Integer.parseInt(args[3]), retrySeconds = Integer.parseInt(args[4]);
        if (!digest.matches("[0-9a-f]{64}") || !digest.equalsIgnoreCase(currentProgram.getExecutableSHA256()))
            throw new IOException("Program executable hash does not match the declared immutable input");
        if (firstSeconds < 1 || retrySeconds < firstSeconds) throw new IllegalArgumentException("Invalid timeouts");
        if (Files.exists(out)) throw new IOException("Refusing to overwrite an existing export: " + out);
        Files.createDirectories(out.resolve("functions"));
        Files.createDirectories(out.resolve("assembly"));
        try (PrintWriter w = writer("STARTED.json")) {
            w.println("{\"module_id\":" + quote(moduleId) + ",\"input_sha256\":" + quote(digest) +
                ",\"started_utc\":" + quote(java.time.Instant.now().toString()) + "}");
        }

        Listing listing = currentProgram.getListing();
        SymbolTable symbols = currentProgram.getSymbolTable();
        FunctionManager functions = currentProgram.getFunctionManager();
        try (PrintWriter w = writer("symbols.tsv")) {
            w.println("address\tname\ttype\tsource\texternal\tprimary");
            SymbolIterator it = symbols.getAllSymbols(true);
            while (it.hasNext()) { monitor.checkCancelled(); Symbol s = it.next();
                w.println(s.getAddress() + "\t" + cell(s.getName(true)) + "\t" + s.getSymbolType() + "\t" + s.getSource() + "\t" + s.isExternal() + "\t" + s.isPrimary()); }
        }
        try (PrintWriter w = writer("imports.tsv")) {
            w.println("address\tname\ttype");
            SymbolIterator it = symbols.getExternalSymbols();
            while (it.hasNext()) { Symbol s = it.next(); w.println(s.getAddress() + "\t" + cell(s.getName(true)) + "\t" + s.getSymbolType()); }
        }
        try (PrintWriter w = writer("exports.tsv")) {
            w.println("address\tname"); AddressIterator it = symbols.getExternalEntryPointIterator();
            while (it.hasNext()) { Address a = it.next(); Symbol s = symbols.getPrimarySymbol(a); w.println(a + "\t" + cell(s == null ? "" : s.getName(true))); }
        }
        try (PrintWriter w = writer("bookmarks.tsv")) {
            w.println("address\ttype\tcategory\tcomment");
            Iterator<Bookmark> it = currentProgram.getBookmarkManager().getBookmarksIterator();
            while (it.hasNext()) { Bookmark b = it.next(); w.println(b.getAddress() + "\t" + cell(b.getTypeString()) + "\t" + cell(b.getCategory()) + "\t" + cell(b.getComment())); }
        }
        long stringCount = 0;
        AddressSet definedData = new AddressSet();
        try (PrintWriter strings = writer("strings.tsv"); PrintWriter data = writer("defined_data.tsv")) {
            strings.println("address\tlength\ttype\tvalue"); data.println("start\tend_inclusive\tlength\ttype");
            DataIterator it = listing.getDefinedData(true);
            while (it.hasNext()) { monitor.checkCancelled(); Data d = it.next();
                definedData.add(d.getMinAddress(), d.getMaxAddress());
                data.println(d.getMinAddress() + "\t" + d.getMaxAddress() + "\t" + d.getLength() + "\t" + cell(d.getDataType().getName()));
                if (StringDataInstance.isString(d)) {
                    StringDataInstance s = StringDataInstance.getStringDataInstance(d);
                    strings.println(d.getAddress() + "\t" + d.getLength() + "\t" + cell(d.getDataType().getName()) + "\t" + cell(s.getStringValue())); stringCount++;
                }
            }
        }
        AddressSet executable = new AddressSet();
        try (PrintWriter w = writer("memory.tsv")) {
            w.println("name\tstart\tend_inclusive\tlength\tread\twrite\texecute\tinitialized\tsha256");
            for (MemoryBlock b : currentProgram.getMemory().getBlocks()) {
                w.println(cell(b.getName()) + "\t" + b.getStart() + "\t" + b.getEnd() + "\t" + b.getSize() + "\t" + b.isRead() + "\t" + b.isWrite() + "\t" + b.isExecute() + "\t" + b.isInitialized() + "\t" + memoryDigest(b));
                if (b.isExecute() && b.isInitialized()) executable.add(b.getStart(), b.getEnd());
            }
        }
        long referenceCount = 0;
        try (PrintWriter w = writer("references.tsv")) {
            w.println("from\tto\ttype\toperand\tprimary\tsource\tfrom_function");
            ReferenceManager manager = currentProgram.getReferenceManager();
            AddressIterator sources = manager.getReferenceSourceIterator(currentProgram.getMemory(), true);
            while (sources.hasNext()) { monitor.checkCancelled(); Address from = sources.next();
                Function owner = functions.getFunctionContaining(from);
                for (Reference r : manager.getReferencesFrom(from)) {
                    w.println(from + "\t" + r.getToAddress() + "\t" + r.getReferenceType() + "\t" + r.getOperandIndex() + "\t" + r.isPrimary() + "\t" + r.getSource() + "\t" + (owner == null ? "" : owner.getEntryPoint())); referenceCount++;
                }
            }
        }
        AddressSet instructionSet = new AddressSet(); long instructionCount = 0, unresolvedFlow = 0;
        try (PrintWriter asm = writer("assembly.tsv"); PrintWriter calls = writer("calls.tsv"); PrintWriter unresolved = writer("unresolved_control_flow.tsv")) {
            asm.println("address\tbytes\tinstruction\tfunction"); calls.println("function\tcall_site\ttarget\ttarget_name\tflow_type");
            unresolved.println("function\taddress\tinstruction\tflow_type\tresolved_flow_count\tnote");
            InstructionIterator it = listing.getInstructions(true);
            while (it.hasNext()) { monitor.checkCancelled(); Instruction i = it.next(); instructionCount++;
                instructionSet.add(i.getMinAddress(), i.getMaxAddress()); Function f = functions.getFunctionContaining(i.getAddress());
                String owner = f == null ? "" : f.getEntryPoint().toString(); Address[] targets = i.getFlows();
                asm.println(i.getAddress() + "\t" + bytes(i) + "\t" + cell(i) + "\t" + owner);
                if (i.getFlowType().isCall()) {
                    if (targets.length == 0) calls.println(owner + "\t" + i.getAddress() + "\t\t<indirect or unresolved>\t" + i.getFlowType());
                    for (Address a : targets) { Symbol s = symbols.getPrimarySymbol(a); calls.println(owner + "\t" + i.getAddress() + "\t" + a + "\t" + cell(s == null ? "" : s.getName(true)) + "\t" + i.getFlowType()); }
                }
                if (i.getFlowType().isComputed() && (i.getFlowType().isCall() || i.getFlowType().isJump())) {
                    unresolved.println(owner + "\t" + i.getAddress() + "\t" + cell(i) + "\t" + i.getFlowType() + "\t" + targets.length + "\tStatic targets do not prove exhaustive indirect-target recovery; inspect references.tsv and table data."); unresolvedFlow++;
                }
            }
        }
        AddressSet executableInstructions = executable.intersect(instructionSet);
        AddressSet executableData = executable.intersect(definedData).subtract(instructionSet);
        AddressSet unknown = executable.subtract(instructionSet).subtract(definedData);
        rangeFile("executable_instruction_ranges.tsv", executableInstructions, "Decoded instructions; not dynamic reachability proof.");
        rangeFile("executable_defined_data_ranges.tsv", executableData, "Currently defined data in an executable memory block.");
        rangeFile("executable_undefined_ranges.tsv", unknown, "May contain padding, embedded data, protected or undiscovered code; must be adjudicated, never automatically counted as functions.");

        DecompInterface decompiler = new DecompInterface(); DecompileOptions options = new DecompileOptions();
        options.grabFromProgram(currentProgram); decompiler.setOptions(options);
        decompiler.toggleCCode(true); decompiler.toggleSyntaxTree(true);
        if (!decompiler.openProgram(currentProgram)) throw new IOException("Decompiler openProgram: " + decompiler.getLastMessage());
        int count = 0, success = 0, failed = 0, retried = 0; long outsideOrigins = 0;
        AddressSet functionBodies = new AddressSet();
        try (PrintWriter index = writer("functions.tsv"); PrintWriter all = writer("full_decompilation.c");
             PrintWriter attempts = writer("decompile_attempts.jsonl"); PrintWriter failures = writer("failures.tsv");
             PrintWriter origins = writer("pcode_origins.tsv"); PrintWriter bodies = writer("function_bodies.tsv")) {
            index.println("address\tname\tsignature\tstatus\tbody_ranges\tbody_bytes\tc_file\tasm_file\tattempts\tmessage\tthunk\tpcode_origins_outside_executable");
            failures.println("address\tname\tattempts\tmessage\tasm_file"); origins.println("function\tinstruction_origin\tinside_executable\tdecoded_instruction");
            bodies.println("function\tstart\tend_inclusive\tlength");
            all.println("/* Ghidra-generated inspection pseudocode, not original source or a buildable reconstruction. module=" + cell(moduleId) + " sha256=" + digest + " */");
            FunctionIterator it = functions.getFunctions(true);
            while (it.hasNext()) { monitor.checkCancelled(); Function f = it.next(); if (f.isExternal()) continue;
                count++; functionBodies.add(f.getBody());
                for (AddressRange range : f.getBody()) bodies.println(f.getEntryPoint() + "\t" + range.getMinAddress() + "\t" + range.getMaxAddress() + "\t" + range.getLength());
                String address = f.getEntryPoint().toString().replace(':', '_');
                String asmFile = "assembly/" + address + ".asm", cFile = "functions/" + address + ".c";
                assembly(f, asmFile); String code = "", message = ""; DecompileResults result = null; boolean ok = false; int used = 0;
                for (int timeout : new int[] { firstSeconds, retrySeconds }) {
                    monitor.checkCancelled(); used++; long started = System.nanoTime(); String error = ""; boolean completed = false, timedOut = false;
                    try {
                        if (used > 1) decompiler.flushCache();
                        result = decompiler.decompileFunction(f, timeout, monitor);
                        completed = result.decompileCompleted(); timedOut = result.isTimedOut();
                        error = result.getErrorMessage() == null ? "" : result.getErrorMessage();
                        if (completed && result.getDecompiledFunction() != null) { code = result.getDecompiledFunction().getC(); ok = code != null && !code.isBlank(); }
                    } catch (Exception e) { monitor.checkCancelled(); error = e.toString(); }
                    message = error;
                    attempts.println("{\"function\":" + quote(f.getEntryPoint().toString()) + ",\"attempt\":" + used +
                        ",\"timeout_seconds\":" + timeout + ",\"elapsed_seconds\":" + ((System.nanoTime()-started)/1.0e9) +
                        ",\"completed\":" + completed + ",\"timed_out\":" + timedOut + ",\"nonempty_c\":" + ok + ",\"message\":" + quote(error) + "}");
                    attempts.flush(); if (ok) break;
                }
                if (used > 1) retried++;
                int functionOutside = 0;
                if (ok && result != null && result.getHighFunction() != null) {
                    Set<Address> locations = new TreeSet<>(); Iterator<PcodeOpAST> ops = result.getHighFunction().getPcodeOps();
                    while (ops.hasNext()) { Address a = ops.next().getSeqnum().getTarget(); if (currentProgram.getMemory().contains(a)) locations.add(a); }
                    for (Address a : locations) { boolean inside = executable.contains(a); if (!inside) functionOutside++;
                        origins.println(f.getEntryPoint() + "\t" + a + "\t" + inside + "\t" + (listing.getInstructionAt(a) != null)); }
                }
                outsideOrigins += functionOutside;
                String header = "/* Module: " + cell(moduleId).replace("*/", "* /") + "; SHA256: " + digest + "\n * Function: " + f.getEntryPoint() + " " + cell(f.getName(true)).replace("*/", "* /") +
                    "\n * Signature and identifiers may be inferred. Body: " + ranges(f.getBody()) +
                    "\n * Decompiler message: " + cell(message).replace("*/", "* /") + "\n */\n";
                if (ok) {
                    success++; try (PrintWriter w = writer(cFile)) { w.print(header); w.print(code); }
                    all.print(header); all.println(code);
                } else {
                    failed++; cFile = ""; failures.println(f.getEntryPoint() + "\t" + cell(f.getName(true)) + "\t" + used + "\t" + cell(message) + "\t" + asmFile);
                    all.println("/* C unavailable for " + f.getEntryPoint() + "; see " + asmFile + " and decompile_attempts.jsonl. */");
                }
                index.println(f.getEntryPoint() + "\t" + cell(f.getName(true)) + "\t" + cell(f.getSignature()) + "\t" + (ok ? "decompiled" : "failed") + "\t" + ranges(f.getBody()) + "\t" + f.getBody().getNumAddresses() + "\t" + cFile + "\t" + asmFile + "\t" + used + "\t" + cell(message) + "\t" + f.isThunk() + "\t" + functionOutside);
                index.flush(); failures.flush(); all.flush();
                if (count % 100 == 0) println("Exported " + count + " functions, C=" + success + ", failed=" + failed);
            }
        } finally { decompiler.dispose(); }
        AddressSet outsideFunctions = instructionSet.subtract(functionBodies);
        rangeFile("instructions_outside_functions.tsv", outsideFunctions, "Decoded instructions outside any recovered function body.");
        try (PrintWriter w = writer("summary.json")) {
            w.println("{\n\"schema\":1,\n\"export_complete\":true,\n\"module_id\":" + quote(moduleId) + ",\n\"input_sha256\":" + quote(digest) +
                ",\n\"program\":" + quote(currentProgram.getName()) + ",\n\"program_source_path\":" + quote(currentProgram.getExecutablePath()) +
                ",\n\"language\":" + quote(currentProgram.getLanguageID().toString()) + ",\n\"compiler\":" + quote(currentProgram.getCompilerSpec().getCompilerSpecID().toString()) +
                ",\n\"image_base\":" + quote(currentProgram.getImageBase().toString()) + ",\n\"ghidra_version\":" + quote(ghidra.framework.Application.getApplicationVersion()) +
                ",\n\"functions\":" + count + ",\n\"decompiled\":" + success + ",\n\"failed\":" + failed + ",\n\"retried_functions\":" + retried +
                ",\n\"strings\":" + stringCount + ",\n\"references\":" + referenceCount + ",\n\"instructions\":" + instructionCount + ",\n\"computed_control_flow_sites\":" + unresolvedFlow +
                ",\n\"executable_bytes\":" + executable.getNumAddresses() + ",\n\"executable_instruction_bytes\":" + executableInstructions.getNumAddresses() +
                ",\n\"executable_defined_data_bytes\":" + executableData.getNumAddresses() + ",\n\"executable_undefined_bytes\":" + unknown.getNumAddresses() +
                ",\n\"instruction_bytes_outside_functions\":" + outsideFunctions.getNumAddresses() + ",\n\"pcode_origins_outside_executable\":" + outsideOrigins +
                ",\n\"scope\":\"All currently discovered nonexternal functions exported with explicit failures. Undefined ranges, indirect targets, protected code and decompiler diagnostics require adjudication. This is not proof of original-source recovery or port parity.\"\n}");
        }
        println("AUDITED EXPORT COMPLETE: " + moduleId + " functions=" + count + " failed=" + failed);
    }
}
