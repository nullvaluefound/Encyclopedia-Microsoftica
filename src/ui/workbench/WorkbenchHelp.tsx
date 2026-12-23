import {InvestigationButton} from './InvestigationButton';
import { useRef, useState } from 'react';
import { Icon, type Glyph } from './Icon';
import { useBench } from './session';
import type { LibraryPage } from './Library';
import '../styles/workbench-help.css';

type Section = {title:string;icon:Glyph;tips:[string,string][]};

const topics:Section[]=[
  {title:"Keyboard shortcuts",icon:'terminal',tips:[
    ["/ or Ctrl K","Focus search. Command K also works."],
    ["?","Open Workbench help from outside an editor or input."],
    ["Alt J","Jump to pane. Press 1 for the map, 2 for the dossier, 3 for the editor or 4 for the current trace step. Use 5 for sources, 6 for output, 7 for the article and 8 for the lesson. Escape returns to your place."],
    ["Alt ↓","Filter search results while the search box has focus."],
    ["F2","In an article, look up selected words. Open a component preview on a layered or numbered diagram. In the example editor, explain the call, input, argument or syntax at the cursor. Escape returns to your place. In multi-call labs F2 previews the selected line."],
    ["← →","Move between tabs or trace points. Enter selects."],
    ["Graph","On a desktop graph, Left and Right follow links. Up and Down cycle through branches or links. Home focuses the center, End finds the last link and Escape returns to Graph. Fit resets the zoom for this topic."],
    ["Ctrl Space","Preview and change a supported input in either editor. Put the cursor on a value to choose it. In a multi-call lab, jump to the call palette."],
    ["Arrow keys","Focus a desktop pane divider and adjust its size. Hold Shift for larger steps. Enter or a double-click returns to automatic sizing. You can also use Display settings."],
    ["Ctrl Enter","Simulate the current example or apply an input and simulate. In multi-call labs, simulate the whole program."],
    ["Esc","Dismiss search or a dialog"],
    ["Tab","Move forward or leave the editor"],
    ["Alt ↓ in a lab","In a multi-call editor, move to matching calls. Use the arrow keys to choose, then Enter to insert."],
    ["Ctrl Z","Undo an edit. Ctrl Shift Z redoes it. On Mac use Command."],
    ["Shift F2","During the five-step tour, focus the next action. Choose Return to restore your starting view and keep edits and answers."],
  ]},
  {title:"Explore the atlas",icon:'layers',tips:[
    ["Explore Windows infrastructure","In System, select Infrastructure (Office on compact screens). You can also search for “office network”. Choose a question, step through either case or compare both paths. Select a machine again to visit its next stop. Choosing a machine outside the path takes you to another case. The office is fictional and stays local. Related code opens an independent exercise. Its assumptions are shown with the example."],
    ["See the whole system","In System view, select a labeled area in the drawing or choose it from the list. Open a section, topic and component to see how the parts connect. Follow a task animates the same system as you move through a story. Use the step controls to choose your own pace."],
    ["Follow a Windows story","Choose Stories for a familiar task such as opening a document. Play until the choice, explore both paths and follow a step into its map, evidence or code. Try opens the named input in your chosen language. If the lab already has a different draft, keep it or preview the replacement. Reopen Stories to return to that step in this tab. Search the story list by task, scene or API. Filter it by subject, saved steps, visits in this tab or progress on the two ending checks. A matching step can also open a multi-call lab with its call selected. Look for links back to stories in the articles. The final question records the same check as its lesson."],
    ["Look up a word","Select a word in article text and choose the magnifier or press F2. Browse definitions, calls, parameters, passages and components. Use the up and down arrows in the search field to compare matches. Sources list the supporting documents. Escape returns to the same place."],
    ["Read an article","Choose Article and select Interactive path in the section menu. Play the path or focus a numbered stop. Use the arrow keys, Home or End to move. Read step jumps to the matching explanation. Path evidence shows the sources. Return to the article to continue at that step."],
    ["Link to an activity","Look for the chain icon beside Close in a story, investigation, system view, infrastructure stop, timeline, interactive experiment, complete example or multi-call lab. Select Local link to copy the address or the portable fragment. Paste it into atlas search, check the preview and press Enter to stay in this tab. The link opens a published activity. Closing it leaves the matching topic open. A draft already open in that tab takes priority. Your edits, answers and results stay private."],
    ["Browse by subject","In Maps, choose an area and section to preview its topics. Select a topic name for the article and component list. The arrow opens its map directly. Use the layer button beside a search result to see where it belongs."],
    ["Ask about Windows","Try ‘What is a process?’ or ‘User mode vs kernel mode’. For code, try ‘Read a file in Rust’ or ‘Which header declares ReadFile?’ Ask ‘How do I create a window in C++?’ to jump directly to CreateWindowExW in a multi-call lab. The call palette shows the chosen operation. Existing code stays in the editor. The search box matches common questions to names and calls in the local index. Words only turns off the suggested match and clears filters. Recheck the topic, label and scenario before using an example. Choose a spelling suggestion to use it."],
    ["Find an API, lesson or phrase","Search for an API to open its lab. Add a language to preview code. Try ReadFile in Rust or GetProcessId in C++. Search for a phrase to find its article. Choose Filter to limit results to a type or the current topic. Clearing the query resets these filters."],
    ["Start with a result","Type a symbol such as ERROR_MORE_DATA in search, or open Index → Results to browse worked examples. Compare the input and output, review the assumptions and try the example. Compare outcomes in a lab shows the other presets for that topic. Some labels are plain-language summaries."],
    ["Look up a Windows file","In Files, look up a name from Windows or a call you are studying. Open a map, an example or a related file. The index includes API set names that can redirect to a library. It never reads your device. For paths, only the last name is used."],
    ["Follow a C/C++ build","Search for an exact call like ReadFile. Filter to Files. Open fileapi.h and expand Files for ReadFile. Compare Windows.h, the header with the declaration, the linker input and the runtime library. The reference lists which targets apply."],
    ["Check the source of a claim","In Sources, search by API, page title, topic, date or URL. Pick a source to see which maps, steps and code examples use it. The inspector also has a Find uses button under each citation. Microsoft Learn links open in a separate tab and require a connection."],
    ["Discover related topics","Open Atlas in the index. Choose a dot or use the arrow keys on the ring. The search buttons beside Start and Destination let you find a topic by name, API or component. Narrow destinations to direct or indirect routes. Under All connections, jump to any stop and inspect a shared component on either map. Route guide gathers the articles in order."],
  ]},
  {title:"Trace a request",icon:'route',tips:[
    ["Inspect a component or arrow","Choose a component or an arrow marker to inspect the dossier. Open Sources to check evidence. The trace follows one illustrated path and does not observe a real device."],
    ["Compare one component across topics","Choose Entry in a component dossier to follow the same component across topics. Compare two uses side by side. A map-only appearance has a link to inspect. A traced appearance can take you directly to its step. In Code, expand Other examples to switch calls without losing your draft."],
    ["Follow every link","For every connection around one component, choose All connections in its dossier or Near in Graph. Follow a neighbor, narrow the list to one topic or inspect the evidence behind a link."],
    ["Play the enlarged map","On a desktop choose Focus on the map. Follow the highlighted step, use Play or move along the numbered row with Left, Right, Home and End. Sources opens the evidence for this specific visit, including repeated stops at one component. Show in trace opens the same event in the normal timeline. Escape restores the panels."],
    ["Untangle a layer map","In Layers, open All links. Choose Selection and select a component to show only its connections, or a link to isolate it. Trace links keeps the reference path. Step links follows the arrows into and out of the current trace step. The same control works with Outline. Filters still apply. Show all links restores the other connections."],
    ["Connect two components","Use Connect to follow links across topics. Select either endpoint to search by name. A route can include reverse links and keeps each arrow’s original meaning. Reopen Connect to return to your route."],
    ["Expand a branch","Choose Branch map in Connect or in a component overview. Open several neighbors at once, fold a branch or animate the path from the start to your selection. Reopen Connect to resume the map in this tab."],
    ["Build and play your own route","In Connect, choose Build my route to pick each link yourself. You can also start from a link under All connections. Undo a step, switch topics or play the route. Choose Save route to keep the chosen links. Reopen Saved routes here or choose Study routes in Bookmarks. During replay, add a private note or make a guide with every link and source. Unsaved changes last until you reload or close this tab."],
    ["Read a matrix","Read from the component on the left to the numbered destination above the column. An arrow means there is a link. Choose the arrow to inspect it. The striped cells mark the diagonal."],
  ]},
  {title:"Practice with code",icon:'code',tips:[
    ["What runs here?","These are teaching fragments. Language bindings and initialization may be omitted. The simulator reads only supported inputs and never executes your text."],
    ["Change an input and simulate","In Code, choose a preset or edit the underlined value. The arrows beside Output compare your input in two languages. Choose the function name to locate the call on the map and in the editor. The dossier’s Code tab also has buttons below the preview to select the call or an input. Simulator shows a visual model and includes optional predictions. Step in Code follows the edited statements. Map the call places the operation and result on the reference path. Pick a stop to inspect it or open the trace at the call. Step in Simulator advances the reference trace."],
    ["Explain a call or argument","Hover over the operation, a value or an argument in a recognized example. Open its explanation or visit the matching map location. Press F2 in either example editor for the same guide at your cursor."],
    ["Preview an edit","Use Inputs or press Ctrl Space on an editable number. Preview a supported change before applying it. If the editor offers Preview fix, compare the proposed change to your text. Accept it only if it preserves the value you want."],
    ["Compare two results","After simulating, choose Animate result to compare your draft with a second input. Step through both calls, change B and inspect either result. Apply B and simulate changes your draft."],
    ["Compare a full program with the model","Open Complete examples in Guided labs and filter by subject, or search for complete ReadFile example in Rust. Select a stage to highlight its lines. Choose Compare languages to see the same step in two programs. Use Find call to locate the operation. Full programs shows the surrounding code. Swap languages changes which simulator opens. Windows output was recorded in a separate test. Try loads only the model input into the simulator. Read What to compare before comparing results. The Windows recording beside a matching simulation opens the program again."],
    ["Inspect a Windows recording","Look under How this example was verified for the Windows build, tools, timestamp and source hash. In Compare languages you can check both files. The examples use fixed inputs. A program can differ from the simulator. Try Bare first in PathIsSameRootW to see the documented rule and the different answer observed in five programs on the tested build."],
    ["Complete a practice goal","In Code guide, select Call to inspect each argument and its highlighted expression. Connect it to a trace and solve a practice task. Simulate and check records a completed goal. Your draft and simulated output stay in this tab. Retrying keeps the achievement."],
  ]},
  {title:"Build a multi-call program",icon:'lab',tips:[
    ["Find a lab or resume a draft","Open Multi-call labs from Guided labs, then Browse labs to search by API or resume an edited program. Look for matching calls in the Code tab or the full component entry. Each link selects that call in the program’s palette."],
    ["Add a call and step through it","Type up to 16 palette calls in order, or use Append call. Press F2 in the program editor to try a change on the selected line. Preview shows the effect without modifying your draft or awarding a goal. Apply to editor keeps the change. Choose Step to inspect each call. A completed goal is saved separately from the program text, which lasts only in this tab."],
    ["Debug a program","In Multi-call labs, choose Debug on a recognized draft. Select a line number in Calls to pause before it. Select the code itself to see the state just before the call. Continue jumps to the next breakpoint or the end. Watch a value, then choose Next change to see which call changed it. Step back to investigate. Edit line returns to the draft. The debugger leaves your score alone."],
    ["Use editor suggestions","In a multi-call lab, type two or more letters of a call on a fresh line. Choose the complete line you want, then edit the highlighted number if the call accepts a value. Alt + Down focuses suggestions, the arrows move between them and Escape dismisses them. Undo restores your draft."],
    ["See calls on the map","In a multi-call lab, choose Call map. Select a line number to preview the component, or step through the program. Follow step brings the map back to playback. Dashed buttons mark skipped calls. Use the link picker to see how the component fits into the topic. Arrows describe the reference map, which can show a different example. Other end shows the neighbor. Show state returns to the normal output."],
    ["Compare CPU schedules","Select Scheduler on the Windows map or open Guided labs and Interactive experiments. You can also search for “CPU lab”. Choose CPU scheduling. Pin a schedule, change the wake tick or number of processors and jump to the first different assignment. Follow the selected thread from waiting to running. See the model assumptions for timing limits. Related code opens the corresponding example in your chosen language."],
    ["Watch virtual memory change","Choose Interactive experiments in Guided labs, then Virtual memory. In Boundary, change the byte count from 2 to 1 and compare which pages the range covers. Switch to Residency and touch the trimmed page to see the working set grow. Empty starts with free addresses. Try a fresh reservation, commit a range and touch it. Step back to change any remaining actions. Reset returns to your starting example."],
    ["Race a read against cancellation","Open Interactive experiments in Guided labs and choose Overlapped I/O. Compare Cancel wins and Read wins. The viewer asks for cancellation at the same time in both examples. Change the cancellation delay or the first wait. Check when the byte count becomes available. Change the offset and length, then choose ReadFile under Related code to try the same range in an editor."],
    ["Draw with the GDI pen","Search for “drawing board” or choose Draw on grid in The GDI pen. Start with Blank. Use Move for the first point, then Line for two new corners. Draw back to the start and choose Read position, then Check goal. Arrows move the grid cursor and Enter places it. X and Y also work without a pointer. The board shares the GDI draft and Undo with the lab. Try the House and follow its two MoveToEx calls to see where the pen lifts."],
    ["Interact with a desktop window","Search for “window message lab” to open the interactive window directly. To change its setup, choose Open window program. In Multi-call labs, choose Build a desktop window. Start from the starter or step to a visible window. Choose Interact with window. Click the grid or use the arrows and Enter to move a marker. Send a sample key and step through the queue. Try the same event with translation or repainting turned off. The changes stay in the simulation. The window lab leaves your code and score untouched."],
    ["Compare program runs","In a multi-call lab, choose Compare runs. Compare the editor with the starter, a solution or one of eight recent simulations. Each column follows call order across languages, ignoring blank lines. On side B, try a different argument or call. Step forward to find out what else changes. Previewing earns no credit. Load B asks before replacing the editor. Undo restores your draft. Recent simulations stay in this tab."],
    ["Compare two language bindings","Choose Compare calls on a recognized program. Switch the other language to see both forms of the selected call. You can translate the whole program after it passes validation."],
    ["Undo a change","Undo and Redo follow each program separately, including translations and loaded solutions. In the program editor use Ctrl or Command with Z to undo, or Shift and Z to redo. Closing a lab keeps its recent edits. Reloading this tab or replacing your learning state clears them."],
  ]},
  {title:"Study and review",icon:'chart',tips:[
    ["Follow an investigation","Search investigate ReadFile, choose Investigations in Guided labs, or select Investigate this question in an article. Choose Predict the output to match a sample call to its result. Try every input or language. The round resets on close. Open a task to pin the question beside the map title for this tab. After a task, close it and use the compass to return to the plan. Practice, trace recall and correct answers count across all views. The last practice goal belongs to a related topic. Find a question can show active investigations or missed checks. The pin is temporary. Progress can be backed up."],
    ["Return to a saved topic","In a lesson, open Saved in this topic or Saved in this path. Learning progress also offers the path library. A shared component appears once. Use the topic filter to open a specific use. Resume keeps the selected item, lesson and trace step. Up next looks for an unfinished check."],
    ["Understand your score","The sidebar ring counts checks passed on your current path. Choose the ring for the current lesson. Learning progress shows your total across the atlas. In Path milestones, inspect any path and choose a topic, Code for practice or Trace to try recalling its sequence."],
    ["Practice a trace from memory","Choose Rebuild trace in the timeline or Guided labs to practice each connection. Use a clue or try again if needed. After the last link, retry just the ones that needed help. Recall each link independently once to earn the trace goal. Only completion is saved."],
    ["Retry a missed question","Choose Study reminders or Learning progress for a quick review. Each round covers up to five unlocked questions. Missed answers stay in the queue until you answer correctly."],
    ["Print a study guide","Choose Study guide in an article or expanded learning path. From the library, make a guide from the current page of saved items. Pick the sections to print or download as text. Personal notes are excluded unless you select them. Use Export JSON under Learning state to back up your progress."],
  ]},
  {title:"Save and restore",icon:'storage',tips:[
    ["Share a page","To open a page here, paste its #/ fragment into search. A complete local address works when it matches this atlas. Links to other sites stay closed. In the portable edition, use Local link in an article or entry to omit the folder path. Links exclude notes, searches and code. Editor drafts last only until reload or close."],
    ["Bookmark a component or save a note","Use Bookmark or Add note in the dossier. Use Bookmark step or Add note in Stories or Follow a task to save a particular scene. Open Bookmarks or Saved notes and select Story steps to return to any saved scene. Editing a story note leaves the underlying trace note alone."],
    ["Keep a backup","Open Learning state and choose Export JSON. Check that microsoftica-learning.json was saved. Keep the file private because it includes your notes. If asked, choose I saved this backup. Changes to your work turn the reminder back on."],
    ["Restore from a file","In Learning state choose Import local JSON. Review the summary before confirming. Import replaces the current learning record and discards draft code. Export the current record first if you want to keep it."],
    ["Handle a save failure","If the browser cannot save, or another tab changed the saved record, keep this tab open. Export a copy first. Reload saved version discards this session and reads the browser copy again. It is available in the local server edition."],
  ]},
  {title:"Adjust the display",icon:'settings',tips:[
    ["Find the other panes","On smaller screens use Map, Dossier, Trace and Simulator just below the topic name. On a desktop, drag a divider or focus it and use the arrow keys."],
    ["Change the appearance","Use Display settings in the header to adjust contrast, text and motion. If your system requests reduced motion, follow the sequence manually with Step."],
  ]},
];

function words(value:string){
  return value.toLowerCase().replace(/[+\-]/g,' ').trim().split(/\s+/).filter(Boolean);
}

export function WorkbenchHelp({begin,open}:{begin():void;open(page:LibraryPage):void}){
  const {atlas,initial}=useBench();
  const [query,search]=useState('');
  const input=useRef<HTMLInputElement>(null);
  const terms=words(query);
  const filtering=terms.length>0;
  const hits=topics.map(({title,icon,tips})=>({
    title,icon,tips:tips.filter(([task,body])=>{
      const base=words(title+' '+task+' '+body).join(' ');
      return terms.every(term=>base.includes(term));
    }),
  })).filter(section=>section.tips.length);
  const count=hits.reduce((sum,section)=>sum+section.tips.length,0);
  function clear(){search('');input.current?.focus();}
  function visit(destination:LibraryPage){
    // Give the original launcher focus before replacing one native dialog
    // with another. WebKit otherwise leaves focus on the document body.
    input.current?.closest('dialog')?.close();
    open(destination);
  }
  return <div className="workbench-help">
    <section className="tour-intro">
      <div>
        <span className="eyebrow">Hands-on · {atlas.label}</span>
        <h3>Try the workbench in five steps</h3>
        <p>Inspect a component, check its sources, follow a trace, edit a snippet and answer a question.</p>
      </div>
      <button type="button" className="primary" onClick={begin}><Icon name="compass"/>Start workbench tour</button>
    </section>
    <div className="help-links">
      <button type="button" onClick={()=>visit('jump')}><Icon name="dock" size={16}/>Jump to pane</button>
      {!!atlas.directory.catalog?.contents.length&&<button type="button" onClick={()=>visit('system')}><Icon name="pc" size={16}/>System view</button>}
      {!!atlas.directory.catalog?.stories.length&&<button type="button" onClick={()=>visit('stories')}>
        <Icon name="stories" size={16}/>Windows stories</button>}
      <button type="button" onClick={()=>visit('topics')}><Icon name="book" size={16}/>All topics</button>
      <button type="button" onClick={()=>visit('labs')}><Icon name="lab" size={16}/>Guided labs</button>
      <InvestigationButton where="help"/>
      <button type="button" onClick={()=>visit('storage')}><Icon name="storage" size={16}/>Learning state</button>
    </div>
    <div className="help-find">
      <Icon name="search" size={16}/>
      <input ref={input} value={query} maxLength={100} onChange={e=>search(e.currentTarget.value)}
        aria-label="Filter help" placeholder="Search tips and shortcuts" autoComplete="off" spellCheck={false}
        onKeyDown={event=>{
          if(event.key==='Escape'&&query&&!event.nativeEvent.isComposing){
            event.preventDefault();event.stopPropagation();clear();
          }
        }}/>
      {!!query&&<button type="button" aria-label="Clear help filter" onClick={clear}><Icon name="close"/></button>}
    </div>
    <small role="status" aria-atomic="true">{filtering?(count===0?'No matching tips. Try “trace”, “save” or “F2”.':
      count===1?'1 matching tip':count+' matching tips'):'Choose a section or type a word to find a tip.'}</small>
    <div className="help-options">
      {hits.map(({title,icon,tips})=><details key={title+(filtering?query:'')} open={filtering}>
        <summary><Icon name={icon} size={17}/>{title}<Icon name="caret" size={16}/></summary>
        <dl className={icon==='terminal'?'help-keys':''}>
          {tips.map(([name,body])=><div key={name}>
            <dt>{icon==='terminal'?<kbd>{name}</kbd>:name}</dt>
            <dd>{body}</dd>
          </div>)}
        </dl>
      </details>)}
    </div>
    {initial.mode==='portable'&&<p className="warning">{import.meta.env.MODE==='pages'?'Web edition · Export progress before closing or reloading.':'Portable edition · Export progress before closing or reloading.'}</p>}
    <details className="help-about"><summary>About the atlas</summary>
      <p>An independent educational project. Microsoft does not sponsor or endorse this work.</p>
      <p>Microsoftica {atlas.directory.catalog?.version??atlas.pack.appVersion} · {atlas.directory.slices.size} maps · Catalog dated {atlas.directory.catalog?.reviewed}</p>
      <p>Source-linked entries have citations and automatic consistency checks. Independent technical review is pending. The file-open pack records its own review status. Traces illustrate possible paths.</p>
      <code>{atlas.directory.digest}</code>
      <p>{atlas.pack.packId} · {atlas.pack.version} · Schema {atlas.manifest.schemaVersion}</p>
      <code>{atlas.manifest.digest}</code>
    </details>
    {import.meta.env.MODE==='pages'?<p className="project-links">
      <a href="https://github.com/nullvaluefound/Encyclopedia-Microsoftica" target="_blank" rel="noreferrer">Source on GitHub</a>
      <a href={import.meta.env.BASE_URL+'LICENSE.txt'} target="_blank" rel="noreferrer">MIT license</a>
      <a href={import.meta.env.BASE_URL+'THIRD-PARTY-NOTICES.txt'} target="_blank" rel="noreferrer">Third-party licenses</a>
    </p>:initial.mode==='portable'&&<details className="help-about"><summary>Third-party licenses</summary>
      <pre>{document.querySelector<HTMLTemplateElement>('#runtime-notices')?.content.textContent}</pre>
    </details>}
  </div>;
}
