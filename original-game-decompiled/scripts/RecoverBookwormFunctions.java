// Conservative whole-image function discovery after initial auto-analysis.
// Every new boundary has a retained reason; no existing body/data is cleared.
// @category Bookworm.FullGame
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.*;
import ghidra.program.model.listing.*;
import ghidra.program.model.symbol.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class RecoverBookwormFunctions extends GhidraScript {
    private boolean executable(Address a) {
        return currentProgram.getMemory().contains(a) &&
            currentProgram.getMemory().getBlock(a).isExecute();
    }
    @Override public void run() throws Exception {
        String[] args = getScriptArgs();
        if(args.length != 2) throw new IllegalArgumentException("OUTPUT_TSV PRIOR_ENTRY_TSV");
        Path out = Paths.get(args[0]);
        if(Files.exists(out)) throw new IOException("Refusing to overwrite recovery ledger");
        Listing listing = currentProgram.getListing();
        FunctionManager fm = currentProgram.getFunctionManager();
        int initial = fm.getFunctionCount(), created = 0;
        TreeMap<Address,String> seeds = new TreeMap<>();
        for(String line:Files.readAllLines(Paths.get(args[1]),StandardCharsets.UTF_8)) {
            if(line.startsWith("address\t") || line.isBlank()) continue;
            String[] parts=line.split("\t");
            seeds.put(toAddr(parts[0]),"prior_hopper_entry:"+parts[1]);
        }
        try(PrintWriter log=new PrintWriter(Files.newBufferedWriter(out,StandardCharsets.UTF_8))) {
            log.println("address\tevidence\tresult\tpass");
            for(int pass=0;pass<5;pass++) {
                TreeMap<Address,String> candidates=new TreeMap<>();
                if(pass==0)candidates.putAll(seeds);
                InstructionIterator instructions=listing.getInstructions(true);
                while(instructions.hasNext()) {
                    monitor.checkCancelled(); Instruction i=instructions.next();
                    if(i.getFlowType().isCall()) for(Address target:i.getFlows())
                        if(executable(target))candidates.putIfAbsent(target,"direct_call_from:"+i.getAddress());
                    if(fm.getFunctionContaining(i.getAddress())!=null)continue;
                    String instruction=i.toString(),mnemonic=i.getMnemonicString();
                    if(instruction.equals("PUSH EBP")) {
                        Instruction next=listing.getInstructionAfter(i.getAddress());
                        if(next!=null && next.getAddress().equals(i.getMaxAddress().next()) && next.toString().equals("MOV EBP,ESP"))
                            candidates.putIfAbsent(i.getAddress(),"orphan_decoded_frame_prologue");
                    }
                    boolean plausible=mnemonic.equals("MOV")||mnemonic.equals("LEA")||mnemonic.equals("RET")||
                        mnemonic.equals("JMP")||mnemonic.equals("FLD")||instruction.startsWith("SUB ESP,")||
                        instruction.matches("XOR (EAX|EBX|ECX|EDX|ESI|EDI),\\1")||
                        instruction.matches("PUSH (EAX|EBX|ECX|EDX|ESI|EDI|EBP|0x[0-9a-f]+)");
                    ReferenceIterator refs=currentProgram.getReferenceManager().getReferencesTo(i.getAddress());
                    while(refs.hasNext()) {
                        Reference r=refs.next();
                        if(plausible && r.getReferenceType().isData() && listing.getInstructionContaining(r.getFromAddress())==null)
                            candidates.putIfAbsent(i.getAddress(),"data_reference_to_decoded_code:"+r.getFromAddress());
                    }
                    if(i.getAddress().getOffset()%16==0 &&
                       (mnemonic.equals("PUSH")||mnemonic.equals("MOV")||mnemonic.equals("XOR")||
                        mnemonic.equals("LEA")||mnemonic.equals("FLD")||instruction.startsWith("SUB ESP,"))) {
                        Instruction previous=listing.getInstructionBefore(i.getAddress());
                        if(previous!=null && previous.getFallThrough()==null && !previous.getFlowType().isCall()) {
                            long gap=i.getAddress().subtract(previous.getMaxAddress())-1;
                            boolean padding=gap>=0&&gap<=32;
                            for(long n=1;padding&&n<=gap;n++) {
                                int value=currentProgram.getMemory().getByte(previous.getMaxAddress().add(n))&255;
                                padding=value==0||value==0x90||value==0xcc;
                            }
                            if(padding)candidates.putIfAbsent(i.getAddress(),"heuristic_aligned_decoded_block_after_closed_flow");
                        }
                    }
                }
                int before=created;
                for(Map.Entry<Address,String> item:candidates.entrySet()) {
                    monitor.checkCancelled();Address address=item.getKey();String reason=item.getValue();
                    Function containing=fm.getFunctionContaining(address);
                    if(containing!=null) {
                        if(reason.startsWith("prior_hopper"))log.println(address+"\t"+reason+"\tcovered_by:"+containing.getEntryPoint()+"\t"+pass);
                        continue;
                    }
                    if(!executable(address)){log.println(address+"\t"+reason+"\tnot_executable\t"+pass);continue;}
                    if(listing.getInstructionAt(address)==null) {
                        if(!reason.startsWith("direct_call")&&!reason.startsWith("prior_hopper"))continue;
                        if(listing.getDefinedDataContaining(address)!=null){log.println(address+"\t"+reason+"\tconflicts_with_defined_data\t"+pass);continue;}
                        disassemble(address);
                    }
                    if(listing.getInstructionAt(address)==null){log.println(address+"\t"+reason+"\tno_instruction\t"+pass);continue;}
                    Function f=createFunction(address,null);
                    if(f==null)log.println(address+"\t"+reason+"\tcreation_rejected\t"+pass);
                    else {created++;f.setComment("Additional function-entry candidate: "+reason+". Analyst/tool inference; verify boundary against assembly.");log.println(address+"\t"+reason+"\tcreated\t"+pass);}
                }
                log.flush();
                if(created==before)break;
            }
        }
        println("BOOKWORM DISCOVERY COMPLETE: initial="+initial+" created="+created+" final="+fm.getFunctionCount());
    }
}
