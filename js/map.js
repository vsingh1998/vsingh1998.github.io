/*
  The map: Vikram's work as a three-row network with a reading panel.

    top     skills that run through his career,
    middle  the work itself, in time order,
    bottom  the places he did it.

  Every line is a connection taken from his CV. Selecting a node (click, search, the chips in
  the reading panel, or the arrow keys) lights the whole thread it belongs to, keeps a signal
  wave running through it, and shows its write-up.
  "#map/<id>" in the address links straight to a node.
*/
(function () {
  "use strict";

  var root = document.querySelector("[data-map]");
  if (!root) return;

  var NS = "http://www.w3.org/2000/svg";
  var W = 1000;
  var H = 440; // follows the stage's shape, see resize()

  var stage = root.querySelector("[data-stage]");
  var scroller = root.querySelector("[data-scroll]");
  var reader = root.querySelector("[data-reader]");
  var live = root.querySelector("[data-live]");
  var input = root.querySelector("[data-search-input]");
  var results = root.querySelector("[data-search-results]");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var GH = "https://github.com/vsingh1998/";
  var DRIVE = "https://drive.google.com/file/d/";

  /* ---------------------------------------------------------------- Content */

  var ERAS = [
    { id: "signals", label: "Signals", when: "2016", x0: 30, x1: 190 },
    { id: "pixels", label: "Pixels", when: "2020", x0: 190, x1: 340 },
    { id: "roads", label: "Roads", when: "2023", x0: 340, x1: 540 },
    { id: "arms", label: "Arms", when: "2025", x0: 540, x1: 740 },
    { id: "humanoids", label: "Humanoids", when: "now", x0: 740, x1: 970 }
  ];

  var WORK = [
    {
      id: "eeg", era: "signals", label: "EEG seizures", title: "Seizure detection from EEG", meta: "2018 to 2019, Aligarh Muslim University",
      lede: "My first paper: detecting epileptic seizures in EEG recordings with classical machine learning.",
      points: ["Split each recording into sequential segments, then extracted features and selected them with PCA", "Compared several classifiers with 10-fold cross-validation", "Published at ICSPC 2019 (IEEE Xplore) with Z. K. Ahmad and Y. U. Khan"],
      links: [["Paper", "https://ieeexplore.ieee.org/document/8976487"], ["Code", GH + "epileptic-seizure-detection"]],
      keys: "eeg seizure epilepsy epileptic paper publication publications ieee icspc pca research"
    },
    {
      id: "parking", era: "signals", label: "Smart parking", title: "Vision-based smart parking", meta: "2018, IIT Delhi",
      lede: "A system that finds occupied slots and the nearest free space in a parking lot, built during a summer fellowship.",
      points: ["Background subtraction with an Otsu threshold to detect cars", "Optical character recognition to read the slot labels", "Implemented in MATLAB on a model prototype"],
      links: [["Code", GH + "smart-parking-system"]],
      keys: "parking car occupancy ocr matlab gipedi"
    },
    {
      id: "signatures", era: "signals", label: "Signatures", title: "Offline signature verification", meta: "2019, Université du Québec à Trois-Rivières",
      lede: "A correlation-based system that verifies handwritten signatures, built as a Mitacs Globalink intern in Canada.",
      points: ["60 feature points per signature from splitting the skeletonised strokes: 6% more accurate than 30 or 12 points", "Noise reduction with the discrete wavelet transform before skeletonisation", "An image-processing pipeline that extracts signatures from identity cards"],
      links: [["Code", GH + "handwritten-signatures-extraction-and-verification"]],
      keys: "signature handwritten verification wavelet dwt mitacs globalink canada"
    },
    {
      id: "oral-lesions", era: "signals", label: "Oral lesions", title: "Oral lesion segmentation", meta: "2019 to 2020, bachelor thesis",
      lede: "My bachelor thesis: segmenting oral buccal mucosa lesions in photographs of the mouth.",
      points: ["A U-Net with an EfficientNet-B3 backbone, reaching a Dice score of 0.759 and a Jaccard index of 0.615", "An image-processing algorithm that turns the marked lesions in each photo into ground-truth masks"],
      links: [["Thesis", DRIVE + "1FI_eDGM7VBKL1raAwhg860ctoD7zht_I/view"], ["Code", GH + "oral-lesion-segmentation"]],
      keys: "oral lesion buccal mucosa bachelor thesis unet medical cancer"
    },
    {
      id: "histopathology", era: "pixels", label: "Histopathology", title: "Histopathology segmentation", meta: "2020, Onward Assist",
      lede: "Segmenting Ki67 and ER/PR stained whole-slide images to support breast-cancer diagnosis.",
      points: ["Compared U-Net, ResNet, YOLOv3 and U-Net3+; a U-Net with an EfficientNet-B3 backbone raised the F-score by 9% and cut inference time by 5%", "CycleGAN stain normalisation that generalised 40% better to unseen data", "A full pipeline for pre-processing, segmentation and post-processing"],
      keys: "histopathology pathology ki67 ihc slide breast cancer medical cyclegan stain"
    },
    {
      id: "brain-mri", era: "pixels", label: "Brain MRI", title: "Brain-metastasis detection on MRI", meta: "2022 to 2023, DFKI",
      lede: "Detecting brain metastases in 3D MRI scans as a research assistant.",
      points: ["Evaluated YOLOv3 and Faster R-CNN for metastasis detection", "Led a study towards an end-to-end pipeline for detecting and classifying metastases", "Validated the pipeline with radiologists"],
      keys: "brain mri metastases metastasis medical radiology yolo detection"
    },
    {
      id: "inpainting", era: "pixels", label: "Inpainting", title: "Generative image inpainting", meta: "2022, course project at Saarland University",
      lede: "A lighter inpainting model: EdgeConnect rebuilt around a global layer.",
      points: ["3× fewer trainable parameters and 2× fewer floating-point operations at similar quality"],
      links: [["Report", DRIVE + "1NEf8IY18Vt8YxH9Klowqc6qMlaEh25dt/view"], ["Code", GH + "HLCV_project"]],
      keys: "inpainting edgeconnect global layer gan course project"
    },
    {
      id: "road-edges", era: "roads", label: "Road edges", title: "Road-edge detection", meta: "2023, Robert Bosch",
      lede: "Detecting and classifying road edges for autonomous driving, as a computer vision intern.",
      points: ["Compared anchor-based and row-based detection: 5% higher mAP for the final algorithm", "Multi-label classification of road-edge styles", "Compared handcrafted features with deep learning for efficient detection"],
      keys: "road edge edges autonomous driving bosch car detection map"
    },
    {
      id: "thesis", era: "roads", label: "Feature compression", title: "Learned feature compression", meta: "Dec 2023 to Oct 2024, master thesis at Volkswagen",
      lede: "My master thesis: compressing transformer segmentation models for resource-constrained computing in autonomous driving.",
      points: ["Entropy-based learned feature compression, with bottlenecks in SegFormer, SegDeformer and MaskFormer", "3× fewer FLOPs and 2× fewer parameters at the same segmentation accuracy", "Knowledge distillation with CLIP and SigLIP losses for better feature alignment"],
      links: [["Thesis", DRIVE + "1BVmd8O6FTAa8XcmsQypCehjdhG-yYm8E/view"]],
      keys: "master thesis compression distillation entropy segformer maskformer clip siglip autonomous driving vw volkswagen flops"
    },
    {
      id: "cancer-progression", era: "roads", label: "Cancer progression", title: "Breast-cancer imaging", meta: "2024, Aileen Health",
      lede: "Data and models for breast-cancer imaging, as a computer vision engineer.",
      points: ["An AWS data pipeline for breast imaging in DICOM format", "Diffusion models for analysing how breast cancer progresses"],
      keys: "breast cancer dicom aws diffusion medical aileen health"
    },
    {
      id: "driving-vlas", era: "roads", label: "Driving VLAs", title: "Vision-language-action models for driving", meta: "Jan to Apr 2025, DFKI",
      lede: "Vision-language and vision-language-action models for end-to-end autonomous driving.",
      points: ["Worked with OmniDrive, DriveVLM and Senna", "Benchmarked them and identified improvements for real-world deployment"],
      keys: "vla vlm vision language action driving autonomous omnidrive drivevlm senna end to end"
    },
    {
      id: "pick-and-place", era: "arms", label: "Pick and place", title: "AI pick and place", meta: "Sereact",
      lede: "Vision for Sereact’s AI pick-and-place solution, running in production.",
      points: ["Implemented the dynamic placing algorithm", "Implemented 3D bounding-box estimation", "Both improved the performance of systems in production"],
      keys: "pick place placing picking bounding box 3d warehouse packing"
    },
    {
      id: "dual-arm", era: "arms", label: "Dual-arm returns", title: "Dual-arm returns handling", meta: "Sereact",
      lede: "Sereact’s dual-arm product for handling returns, now rolling out to 100+ stations across Zalando sites.",
      points: ["Core contributor, from site visits and solution definition to engineering", "Worked on control and on training Cortex models for the task"],
      keys: "dual arm bimanual returns zalando stations garments"
    },
    {
      id: "neo-cortex", era: "arms", label: "Neo Cortex", title: "Neo Cortex", meta: "Sereact",
      lede: "The data platform behind Sereact’s Cortex robot foundation model: its memory.",
      points: ["I architected and built it", "Data review, augmentation and subtask labelling in one system", "Connected directly to model training"],
      keys: "neo cortex neocortex data platform memory labelling labeling augmentation training"
    },
    {
      id: "handheld", era: "arms", label: "Handheld capture", title: "Handheld data capture", meta: "Sereact",
      lede: "Sereact’s in-house devices for collecting robot-training data: bimanual grippers with wrist and head cameras. I own the product and the engineering.",
      points: ["Multi-camera sync, calibration, per-wrist visual-inertial SLAM at 2–3 cm median error and a gripper-opening keypoint model at 0.23° median error, exporting LeRobot datasets", "Processing per recording cut from 70 to 8 minutes with an unattended upload station", "About 1,000 demonstrations collected with a customer and used to fine-tune vision-language-action models", "Benchmarked against Xense and GenRobot handhelds; Xense tactile handhelds run through the same pipeline"],
      keys: "handheld handhelds capture gripper grippers slam keypoint lerobot demonstrations xense genrobot tactile umi"
    },
    {
      id: "humanoids", era: "humanoids", label: "Humanoids", title: "Humanoid program", meta: "Sereact",
      lede: "I own Sereact’s humanoid program end to end: use cases, hardware strategy, requirements, roadmap and engineering delivery.",
      points: ["Use cases for shelf replenishment, picking and returns, including for the world’s largest furniture retailer and one of the largest grocery retailers (names under NDA)", "A proof of concept with 10 humanoids and 10 AMRs at a customer site, navigating on 3D maps of the entire store", "Tasks include box cutting and lifting loads from 1 to 40 kg"],
      keys: "humanoid humanoids program proof concept poc amr amrs retail retailer store shelf replenishment furniture grocery"
    },
    {
      id: "lens", era: "humanoids", label: "Sereact Lens", title: "Sereact Lens", meta: "Sereact",
      lede: "Sereact’s AI vision product. I own it across product and engineering and lead its engineering team.",
      points: ["50+ units in production at 10+ customers, with a focus on stability", "I define the roadmap and prioritise features from customer feedback", "Built Lens Mirror, which benchmarks models on each customer’s data so model changes are judged on measured performance"],
      keys: "lens mirror vision product customers units stability"
    },
    {
      id: "teleoperation", era: "humanoids", label: "Teleoperation", title: "Whole-body teleoperation and control", meta: "Sereact",
      lede: "Whole-body teleoperation for humanoids, from bipedal to wheeled, used to collect demonstrations for training.",
      points: ["Integrated dexterous hands and humanoid platforms for teleoperation, data collection and learned control", "Trained Sereact’s Cortex model for whole-body control, running on the robot"],
      keys: "teleoperation teleop whole body control wbc bipedal wheeled dexterous hands"
    },
    {
      id: "hardware", era: "humanoids", label: "Hardware scouting", title: "Hardware scouting in China", meta: "Sereact",
      lede: "A sourcing trip across 30+ vendors to choose the hardware for Sereact’s humanoid roadmap.",
      points: ["Technical due diligence on humanoids, hands, arms and teleoperation", "Hands-on benchmarks of hands (Wuji, Sharpa, BrainCo) and humanoids (Galbot, AgiBot, Unitree, Astribot)", "Market and competitor research, and negotiation with suppliers"],
      keys: "hardware scouting sourcing china vendors suppliers wuji sharpa brainco galbot agibot unitree astribot hands"
    },
    {
      id: "website", era: "humanoids", label: "This website", title: "This website", meta: "2026",
      lede: "Built with AI coding agents, as an example of how I prototype with them.",
      points: ["The robots are point clouds, sampled and drawn live in the browser", "Plain HTML, CSS and JavaScript, with no frameworks and no build step"],
      keys: "website site portfolio point cloud agents"
    }
  ];

  var SKILLS = [
    { id: "signal-processing", label: "Signal processing", lede: "Where I started: reading signals before images.", work: ["eeg", "signatures"],
      points: ["EEG: sequential segmentation of recordings for seizure detection, published at ICSPC 2019", "Signatures: wavelet noise reduction and skeletonisation for offline verification"], keys: "signal signals dsp wavelet eeg" },
    { id: "segmentation", label: "Segmentation", lede: "Pixel-level understanding, from medical images to driving scenes.", work: ["oral-lesions", "histopathology", "thesis"],
      points: ["Oral lesions with a U-Net in my bachelor thesis (Dice 0.759)", "Ki67 and ER/PR whole-slide images at Onward Assist (9% higher F-score)", "SegFormer and MaskFormer compressed in my Volkswagen thesis"], keys: "segmentation unet semantic masks" },
    { id: "perception", label: "Perception", lede: "Detection and 3D understanding: the thread through most of my work.", work: ["parking", "brain-mri", "road-edges", "pick-and-place", "handheld", "humanoids"],
      points: ["Detection: parking slots at IIT Delhi, brain metastases on MRI at DFKI, road edges at Bosch", "3D: bounding boxes for pick and place, and per-wrist visual-inertial SLAM in the handheld devices", "At store scale: 3D maps of entire stores for the humanoid proof of concept"], keys: "perception computer vision detection 3d slam cameras" },
    { id: "generative-models", label: "Generative models", lede: "Models that generate images, used for normalisation, completion and progression.", work: ["histopathology", "inpainting", "cancer-progression"],
      points: ["CycleGAN stain normalisation at Onward Assist: 40% better generalisation", "Image inpainting with a global layer at Saarland University", "Diffusion models for breast-cancer progression at Aileen Health"], keys: "generative gan gans cyclegan diffusion genai" },
    { id: "efficient-models", label: "Efficient models", lede: "The same accuracy for less compute.", work: ["histopathology", "inpainting", "thesis"],
      points: ["Volkswagen thesis: 3× fewer FLOPs and 2× fewer parameters", "Inpainting: 3× fewer parameters and 2× fewer FLOPs", "Histopathology: 5% faster inference alongside a 9% higher F-score"], keys: "efficient efficiency compression lightweight flops parameters fast" },
    { id: "foundation-models", label: "Foundation models", lede: "Vision-language-action models, first for cars and now for robots.", work: ["driving-vlas", "dual-arm", "neo-cortex", "handheld", "teleoperation"],
      points: ["DFKI: OmniDrive, DriveVLM and Senna benchmarked for end-to-end driving", "Neo Cortex: the data platform behind Sereact’s Cortex model", "Handheld capture: about 1,000 demonstrations used to fine-tune VLA models", "Humanoids: Cortex trained for whole-body control, running on the robot"], keys: "foundation models vla vlas vlm cortex robot learning imitation policy" },
    { id: "robot-data", label: "Robot data", lede: "Collecting and curating the demonstrations that robots learn from.", work: ["neo-cortex", "handheld", "teleoperation"],
      points: ["Neo Cortex for reviewing, augmenting and labelling data, connected to training", "Handheld devices that export LeRobot datasets, with processing cut from 70 to 8 minutes per recording", "Whole-body teleoperation to collect humanoid demonstrations"], keys: "robot data datasets demonstrations collection curation" },
    { id: "control", label: "Control", lede: "Getting teleoperation and learned policies onto real hardware.", work: ["dual-arm", "teleoperation", "humanoids"],
      points: ["Whole-body teleoperation across humanoid form factors, from bipedal to wheeled", "Cortex trained for humanoid whole-body control, running on the robot", "Control engineering for the dual-arm returns product"], keys: "control controller whole body manipulation" },
    { id: "evaluation", label: "Evaluation", lede: "Decisions based on measurements, for models and for hardware.", work: ["driving-vlas", "handheld", "hardware", "lens"],
      points: ["Lens Mirror benchmarks models on each customer’s data", "Hands and humanoids benchmarked hands-on across 30+ vendors", "In-house handhelds benchmarked against Xense and GenRobot", "OmniDrive, DriveVLM and Senna benchmarked at DFKI"], keys: "evaluation benchmark benchmarks benchmarking metrics testing" },
    { id: "product", label: "Product", lede: "From customer workflow to requirements, roadmap and delivery.", work: ["dual-arm", "humanoids", "hardware", "lens"],
      points: ["Customer discovery and site visits at major retailers", "Requirements and roadmaps for the humanoid program and Sereact Lens", "Hardware strategy: market research, supplier negotiation and hands-on benchmarks", "Solution definition for dual-arm returns at Zalando"], keys: "product management roadmap requirements customers discovery strategy lead" },
    { id: "agentic-ai", label: "Agentic AI", lede: "AI-native product and engineering work.", work: ["website"],
      points: ["AI coding agents (Claude Code) for building and prototyping", "LLM agents and tool use (MCP)", "Multi-agent workflows and workflow automation"], keys: "agentic agents claude code mcp llm llms automation" }
  ];

  var PLACES = [
    { id: "amu", label: "AMU, Aligarh", title: "Aligarh Muslim University", meta: "2016 to 2020, Aligarh, India", work: ["eeg", "oral-lesions"],
      lede: "B.Tech. in Electrical Engineering at ZHCET, grade 1.3 on the German scale.",
      points: ["Undergraduate researcher at the Centre for Interdisciplinary Biomedical and Human Factors Engineering", "Merit scholarship in 2019 for ranking among the top three of 76 students"], keys: "amu aligarh zhcet bachelor btech electrical engineering university education india" },
    { id: "iit-delhi", label: "IIT Delhi", title: "IIT Delhi", meta: "Summer 2018, Delhi, India", work: ["parking"],
      lede: "Summer research fellow in the GIPEDI programme.",
      points: ["One of 25 students in India selected for the programme"], keys: "iit delhi iitd gipedi fellowship" },
    { id: "uqtr", label: "UQTR", title: "Université du Québec à Trois-Rivières", meta: "Jun to Sep 2019, Québec, Canada", work: ["signatures"],
      lede: "Mitacs Globalink research intern at the Interdisciplinary Research Laboratory in Imaging and Combinatorics.",
      points: ["A fully funded 12-week research internship", "The same year I was one of 50 students in India selected for the Khorana Program for Scholars"], keys: "uqtr quebec canada mitacs globalink khorana award scholarship" },
    { id: "onward-assist", label: "Onward Assist", title: "Onward Assist", meta: "Jun to Nov 2020, Hyderabad, India", work: ["histopathology"],
      lede: "Data science research intern, working on histopathology images for breast-cancer diagnosis.", keys: "onward assist health hyderabad intern" },
    { id: "saarland", label: "Saarland", title: "Saarland University", meta: "Oct 2021 to Oct 2024, Saarbrücken", work: ["inpainting", "thesis"],
      lede: "M.Sc. in Visual Computing, grade 1.4 on the German scale.",
      points: ["Course projects in generative image inpainting and semi-supervised image classification", "Master thesis written at Volkswagen"],
      links: [["Semi-supervised code", GH + "NNTI_CV_project"]], keys: "saarland saarbrucken university master msc visual computing education degree" },
    { id: "dfki", label: "DFKI", title: "German Research Center for Artificial Intelligence", meta: "2022 to 2023 and 2025, Saarbrücken", work: ["brain-mri", "driving-vlas"],
      lede: "Research assistant, twice.",
      points: ["Apr 2022 to Jun 2023: brain-metastasis detection on 3D MRI", "Jan to Apr 2025: vision-language-action models for autonomous driving"], keys: "dfki german research center artificial intelligence assistant" },
    { id: "bosch", label: "Bosch", title: "Robert Bosch", meta: "May to Oct 2023, Leonberg", work: ["road-edges"],
      lede: "Computer vision intern, working on road-edge detection for autonomous driving.", keys: "bosch leonberg intern" },
    { id: "volkswagen", label: "Volkswagen", title: "Volkswagen Group", meta: "Dec 2023 to Oct 2024, Wolfsburg", work: ["thesis"],
      lede: "Master thesis student, working on learned feature compression for autonomous driving.", keys: "volkswagen vw wolfsburg thesis" },
    { id: "aileen-health", label: "Aileen Health", title: "Aileen Health", meta: "Jun to Dec 2024, Munich", work: ["cancer-progression"],
      lede: "Computer vision engineer, working on breast-cancer imaging.", keys: "aileen health munich" },
    { id: "sereact", label: "Sereact", title: "Sereact", meta: "Since Apr 2025, Stuttgart", work: ["pick-and-place", "dual-arm", "neo-cortex", "handheld", "humanoids", "lens", "teleoperation", "hardware"],
      lede: "From vision to robotics to product, in three roles.",
      points: ["Computer Vision Engineer, Apr to Oct 2025", "Senior Robotics Engineer, Nov 2025 to Jul 2026", "Staff Engineer and Product Lead, Lens and Humanoid, since Jul 2026"],
      links: [["sereact.ai", "https://sereact.ai"]], keys: "sereact stuttgart current job role staff engineer product lead" }
  ];

  // Search also finds the rest of the page.
  var PAGES = [
    { label: "Download CV", lede: "Two-page PDF", href: "/resources/Vikram_CV.pdf", keys: "cv resume pdf download" },
    { label: "Contact", lede: "Email, LinkedIn, GitHub", href: "#contact", keys: "contact email mail linkedin github reach hire hiring talk available" },
    { label: "Datasheet", lede: "Skills, tools, languages, education", href: "#datasheet", keys: "datasheet skills tools stack python cpp pytorch ros docker aws gcp git languages english hindi german education degree" },
    { label: "The path", lede: "The same work in time order", href: "#path", keys: "path timeline career history journey experience" }
  ];

  var TYPE = { skill: "Skill", work: "Work", place: "Place" };

  /* ---------------------------------------------------------------- Graph */

  var nodes = [], byId = {}, edges = [], pulses = [];

  function add(n, type) {
    n.type = type;
    n.refs = n.links || []; // external links from the write-up
    n.links = [];           // graph neighbours
    n.edges = [];
    nodes.push(n);
    byId[n.id] = n;
    return n;
  }

  ERAS.forEach(function (era) {
    var list = WORK.filter(function (w) { return w.era === era.id; });
    list.forEach(function (w, i) {
      w.x = era.x0 + (i + 0.5) * (era.x1 - era.x0) / list.length;
      add(w, "work");
    });
  });
  nodes.forEach(function (n, i) { n.up = i % 2 === 0; });

  function barycenter(ids) {
    return ids.reduce(function (sum, id) { return sum + byId[id].x; }, 0) / ids.length;
  }

  // Push nodes in one row apart until they keep a minimum gap.
  function spread(list, gap, lo, hi) {
    list.sort(function (a, b) { return a.x - b.x; });
    for (var pass = 0; pass < 80; pass++) {
      for (var i = 1; i < list.length; i++) {
        var d = list[i].x - list[i - 1].x;
        if (d < gap) {
          list[i - 1].x -= (gap - d) / 2;
          list[i].x += (gap - d) / 2;
        }
      }
      list.forEach(function (n) { n.x = Math.max(lo, Math.min(hi, n.x)); });
    }
  }

  function link(a, b, kind) {
    var e = { a: a, b: b, kind: kind };
    edges.push(e);
    a.links.push(b);
    b.links.push(a);
    a.edges.push(e);
    b.edges.push(e);
  }

  SKILLS.forEach(function (s) { s.x = barycenter(s.work); add(s, "skill"); });
  spread(SKILLS, 86, 58, 942);
  SKILLS.forEach(function (s, i) {
    s.up = i % 2 === 0;
    s.work.forEach(function (id) { link(s, byId[id], "skill"); });
  });

  PLACES.forEach(function (p) { p.x = barycenter(p.work); add(p, "place"); });
  spread(PLACES, 90, 58, 942);
  PLACES.forEach(function (p, i) {
    p.up = i % 2 === 0;
    p.work.forEach(function (id) { link(byId[id], p, "place"); });
  });

  function row(type) {
    return nodes.filter(function (n) { return n.type === type; }).sort(function (a, b) { return a.x - b.x; });
  }

  /* ---------------------------------------------------------------- Drawing */

  function svgEl(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  }

  var svg = svgEl("svg", { class: "map__svg", viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "xMidYMid meet", "aria-hidden": "true", focusable: "false" });
  var gEras = svgEl("g", {}, svg);
  var gRows = svgEl("g", {}, svg);
  var gEdges = svgEl("g", {}, svg);  // every connection, quiet
  var gGlow = svgEl("g", {}, svg);   // soft glow under the lit ones
  var gLit = svgEl("g", {}, svg);    // the lit thread
  var gFlow = svgEl("g", {}, svg);   // the signal travelling along it
  var gPulses = svgEl("g", {}, svg); // stray signals elsewhere in the network
  var gNodes = svgEl("g", {}, svg);
  var gTop = svgEl("g", { class: "map__top" }, svg); // labels of lit nodes, drawn above everything

  ERAS.forEach(function (era, i) {
    era.band = svgEl("rect", { class: "map__band" + (i % 2 ? " map__band--alt" : ""), x: i ? era.x0 : 0, y: 0, width: (i === ERAS.length - 1 ? W : era.x1) - (i ? era.x0 : 0) }, gEras);
    era.text = svgEl("text", { class: "map__era", x: (era.x0 + era.x1) / 2, "text-anchor": "middle" }, gEras);
    era.text.textContent = era.label + " " + era.when;
  });

  var rowLabels = [["Skills", "skill"], ["Work", "work"], ["Places", "place"]].map(function (r) {
    var t = svgEl("text", { class: "map__row", x: 10 }, gRows);
    t.textContent = r[0];
    return { el: t, type: r[1] };
  });

  edges.forEach(function (e) {
    e.el = svgEl("path", { class: "map__edge map__edge--" + e.kind }, gEdges);
    e.glow = svgEl("path", { class: "map__glow" }, gGlow);
    e.lit = svgEl("path", { class: "map__lit" }, gLit);
    e.flow = svgEl("path", { class: "map__flow", opacity: 0 }, gFlow);
  });

  nodes.forEach(function (n) {
    var g = svgEl("g", { class: "map__node map__node--" + n.type }, gNodes);
    n.hit = svgEl("circle", { class: "map__hit" }, g);
    n.ring = svgEl("circle", { class: "map__ring", opacity: 0 }, g); // the ripple when a signal arrives
    n.halo = svgEl("circle", { class: "map__halo" }, g);
    n.shape = n.type === "place"
      ? svgEl("rect", { class: "map__dot map__dot--place", rx: 1.5 }, g)
      : svgEl("circle", { class: "map__dot map__dot--" + n.type }, g);
    n.text = svgEl("text", { class: "map__label map__label--" + n.type, "text-anchor": "middle" }, g);
    n.text.textContent = n.label;
    n.el = g;
    g.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") hover(n); });
    g.addEventListener("pointerleave", function () { hover(null); });
    g.addEventListener("click", function () { select(n, { user: true }); });
  });

  stage.appendChild(svg);

  /* ---------------------------------------------------------------- Layout that follows the stage */

  var k = 1;

  function layout() {
    var at = { skill: 0.2 * H, work: 0.5 * H, place: 0.79 * H };
    var zig = Math.min(30, 0.048 * H);
    nodes.forEach(function (n) {
      n.y = at[n.type] + (n.up ? -zig : zig);
      n.el.setAttribute("transform", "translate(" + n.x.toFixed(1) + " " + n.y.toFixed(1) + ")");
    });
    edges.forEach(function (e) {
      var top = e.a.y < e.b.y ? e.a : e.b, bottom = top === e.a ? e.b : e.a, mid = (top.y + bottom.y) / 2;
      var d = "M" + top.x.toFixed(1) + " " + top.y.toFixed(1) + "C" + top.x.toFixed(1) + " " + mid.toFixed(1) + " " + bottom.x.toFixed(1) + " " + mid.toFixed(1) + " " + bottom.x.toFixed(1) + " " + bottom.y.toFixed(1);
      e.top = top;
      [e.el, e.glow, e.lit, e.flow].forEach(function (path) { path.setAttribute("d", d); });
      e.len = e.el.getTotalLength();
    });
    ERAS.forEach(function (era) {
      era.band.setAttribute("height", H);
      era.text.setAttribute("y", (H - 12).toFixed(1));
    });
    rowLabels.forEach(function (r) { r.el.setAttribute("y", (at[r.type] - zig - 30 * k).toFixed(1)); });
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  }

  function resize() {
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    k = W / w;
    H = Math.round(Math.max(360, Math.min(1150, W * h / w)));
    svg.style.setProperty("--k", k.toFixed(4)); // lets CSS keep stroke widths in screen pixels
    layout();
    var fs = 12.5 * k;
    nodes.forEach(function (n) {
      // Better-connected nodes are a little larger.
      var grow = Math.max(0.9, Math.min(1.5, 1 + 0.07 * (n.links.length - 2)));
      var r = (n.type === "skill" ? 5.5 : 4.5) * grow * k;
      n.r = r;
      if (n.type === "place") {
        n.shape.setAttribute("x", -r);
        n.shape.setAttribute("y", -r);
        n.shape.setAttribute("width", 2 * r);
        n.shape.setAttribute("height", 2 * r);
      } else {
        n.shape.setAttribute("r", r);
      }
      n.hit.setAttribute("r", 15 * k);
      n.halo.setAttribute("r", r + 5 * k);
      n.text.setAttribute("font-size", fs.toFixed(2));
      n.text.setAttribute("y", (n.up ? -(r + 7 * k) : r + fs + 3 * k).toFixed(1));
    });
    var small = 10 * k;
    ERAS.forEach(function (era) { era.text.setAttribute("font-size", small.toFixed(2)); });
    rowLabels.forEach(function (r) { r.el.setAttribute("font-size", small.toFixed(2)); });
    apply();
    fades();
  }

  /* ---------------------------------------------------------------- Selection and the thread it lights */

  var selected = null, hoverNode = null, kbdNode = null;
  var wave = { focus: null, lit: [], hops: {}, start: 0, two: false };

  // Everything a node reaches. A project lights its skills and its place. A skill or a place
  // goes one hop further: a place lights its projects and the skills they used, a skill lights
  // its projects and where they happened.
  function traceOf(n) {
    var hops = {}, lit = [];
    hops[n.id] = 0;
    n.edges.forEach(function (e) {
      var to = e.a === n ? e.b : e.a;
      lit.push({ e: e, from: n, to: to, hop: 1 });
      hops[to.id] = 1;
    });
    if (n.type !== "work") {
      var far = n.type === "place" ? "skill" : "place";
      lit.slice().forEach(function (first) {
        first.to.edges.forEach(function (e) {
          var to = e.a === first.to ? e.b : e.a;
          if (to.type !== far) return;
          lit.push({ e: e, from: first.to, to: to, hop: 2 });
          if (hops[to.id] == null) hops[to.id] = 2;
        });
      });
    }
    return { hops: hops, lit: lit };
  }

  // opts.reveal draws the thread in from the node; opts.force restarts it even if the focus is the same.
  function apply(opts) {
    opts = opts || {};
    var focus = hoverNode || kbdNode || selected;
    if (focus !== wave.focus || opts.force) {
      var t = focus ? traceOf(focus) : { hops: {}, lit: [] };
      var reveal = !!opts.reveal && !motion.matches;
      wave.focus = focus;
      wave.hops = t.hops;
      wave.lit = t.lit;
      wave.two = t.lit.some(function (l) { return l.hop === 2; });
      wave.start = performance.now();
      edges.forEach(function (e) { e.on = null; });
      t.lit.forEach(function (l) {
        l.dir = l.from === l.e.top ? 1 : -1; // paths run top to bottom
        l.done = !reveal;
        l.e.on = l;
      });
      edges.forEach(function (e) {
        var l = e.on, cls = l ? " is-on is-hop" + l.hop : "";
        e.glow.setAttribute("class", "map__glow" + cls);
        e.lit.setAttribute("class", "map__lit" + cls);
        e.flow.setAttribute("opacity", 0);
        if (l && reveal) {
          e.lit.setAttribute("stroke-dasharray", e.len.toFixed(1) + " " + e.len.toFixed(1));
          e.lit.setAttribute("stroke-dashoffset", (l.dir * e.len).toFixed(1));
        } else {
          e.lit.removeAttribute("stroke-dasharray");
          e.lit.removeAttribute("stroke-dashoffset");
        }
      });
      nodes.forEach(function (n) {
        n.ring.setAttribute("opacity", 0);
        n.shape.removeAttribute("transform");
      });
    }
    nodes.forEach(function (n) {
      var hop = wave.hops[n.id];
      n.el.classList.toggle("is-focus", n === focus);
      n.el.classList.toggle("is-near", hop === 1);
      n.el.classList.toggle("is-far", hop === 2);
      n.el.classList.toggle("is-selected", n === selected);
      n.el.classList.toggle("is-kbd", n === kbdNode);
    });
    svg.classList.toggle("has-focus", !!focus);
    svg.classList.toggle("is-tracing", !!(hoverNode || kbdNode)); // dim harder while tracing a thread
    // Copy the lit labels onto a top layer so nothing covers them. The nodes themselves
    // never move in the DOM, which would cancel a click that is in progress.
    gTop.textContent = "";
    [focus, selected].forEach(function (n, i) {
      if (!n || (i === 1 && n === focus)) return;
      var label = n.text.cloneNode(true);
      label.setAttribute("transform", n.el.getAttribute("transform"));
      gTop.appendChild(label);
    });
    run();
  }

  function hover(n) {
    hoverNode = n;
    apply();
  }

  function center(n, smooth) {
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 2) return;
    var x = n.x / k - scroller.clientWidth / 2;
    scroller.scrollTo({ left: Math.max(0, x), behavior: smooth && !motion.matches ? "smooth" : "auto" });
  }

  function select(n, opts) {
    opts = opts || {};
    if (!n) return;
    var changed = n !== selected;
    selected = n;
    apply({ reveal: changed, force: changed });
    render(n, changed && opts.user);
    if (opts.center) center(n, opts.user);
    if (opts.user && window.history && history.replaceState) history.replaceState(null, "", "#map/" + n.id);
  }

  /* ---------------------------------------------------------------- Reading panel */

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function chips(list) {
    return list.map(function (n) {
      return "<button type=\"button\" class=\"chip\" data-go=\"" + n.id + "\"><span class=\"glyph glyph--" + n.type + "\" aria-hidden=\"true\"></span>" + esc(n.label) + "</button>";
    }).join("");
  }

  // What a node connects to, as groups for the reading panel (same reach as the lit thread).
  function reach(n) {
    var byX = function (a, b) { return a.x - b.x; };
    var of = function (type) { return n.links.filter(function (l) { return l.type === type; }).sort(byX); };
    if (n.type === "work") {
      var places = of("place");
      return [["Skills", "skill", of("skill")], [places.length > 1 ? "Places" : "Place", "place", places]];
    }
    var work = of("work"), farType = n.type === "place" ? "skill" : "place", seen = {}, far = [];
    work.forEach(function (w) {
      w.links.forEach(function (l) {
        if (l.type === farType && !seen[l.id]) { seen[l.id] = true; far.push(l); }
      });
    });
    return [["Work", "project", work], [farType === "skill" ? "Skills" : "Places", farType, far.sort(byX)]];
  }

  function related(n) {
    return reach(n).filter(function (g) { return g[2].length; }).map(function (g) {
      return "<div><dt>" + g[0] + "</dt><dd>" + chips(g[2]) + "</dd></div>";
    }).join("");
  }

  function countOf(n) {
    return reach(n).filter(function (g) { return g[2].length; }).map(function (g) {
      return g[2].length + " " + g[1] + (g[2].length === 1 ? "" : "s");
    }).join(", ");
  }

  var CHEVRON = "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M10 3L5 8l5 5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";

  function html(n) {
    var list = row(n.type), i = list.indexOf(n);
    var prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
    var links = n.refs.map(function (l) {
      return "<a href=\"" + esc(l[1]) + "\">" + esc(l[0]) + "</a>";
    });
    if (n.type === "work" && n.id !== "website") links.push("<a href=\"#" + n.era + "\">See it on the path</a>");
    return "<div class=\"reader__main\">" +
        "<div class=\"reader__top\">" +
          "<p class=\"reader__meta\"><span class=\"glyph glyph--" + n.type + "\" aria-hidden=\"true\"></span><span class=\"reader__type\">" + TYPE[n.type] + "</span> " + (n.meta ? "<span>" + esc(n.meta) + "</span>" : "") + "</p>" +
          "<p class=\"reader__nav\">" +
            "<button type=\"button\" class=\"reader__step\" data-go=\"" + prev.id + "\" aria-label=\"Previous: " + esc(prev.label) + "\">" + CHEVRON + "</button>" +
            "<button type=\"button\" class=\"reader__step reader__step--next\" data-go=\"" + next.id + "\" aria-label=\"Next: " + esc(next.label) + "\">" + CHEVRON + "</button>" +
          "</p>" +
        "</div>" +
        "<h3 class=\"reader__title\">" + esc(n.title || n.label) + "</h3>" +
        "<p class=\"reader__lede\">" + esc(n.lede) + "</p>" +
        "<p class=\"reader__count\">" + esc(countOf(n)) + "</p>" +
        (links.length ? "<p class=\"reader__links\">" + links.join("") + "</p>" : "") +
      "</div>" +
      "<div class=\"reader__side\">" +
        (n.points && n.points.length ? "<ul class=\"reader__points\">" + n.points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" : "") +
        "<dl class=\"reader__rel\">" + related(n) + "</dl>" +
      "</div>";
  }

  var swap = 0;
  function render(n, animate) {
    clearTimeout(swap);
    if (!animate || motion.matches) {
      reader.classList.remove("is-swapping");
      reader.innerHTML = html(n);
      return;
    }
    reader.classList.add("is-swapping");
    swap = setTimeout(function () {
      reader.innerHTML = html(n);
      reader.classList.remove("is-swapping");
    }, 140);
  }

  reader.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-go]");
    if (!btn) return;
    var id = btn.getAttribute("data-go");
    var step = btn.classList.contains("reader__step");
    select(byId[id], { user: true, center: true });
    // Keep keyboard focus on the same control after the panel is redrawn.
    if (step) {
      setTimeout(function () {
        var again = reader.querySelector(btn.classList.contains("reader__step--next") ? ".reader__step--next" : ".reader__step");
        if (again) again.focus();
      }, motion.matches ? 0 : 160);
    }
  });

  /* ---------------------------------------------------------------- Search */

  var STOP = ["a", "an", "the", "is", "are", "was", "were", "be", "to", "of", "in", "on", "at", "for", "and", "or", "with", "about", "me", "tell", "what", "whats", "which", "does", "do", "did", "he", "his", "him", "you", "your", "can", "could", "i", "my", "please", "some", "any", "there", "that", "it", "its", "has", "have", "had", "by", "from", "as", "so", "show", "how", "who", "where", "work", "worked", "vikram", "singh", "s"];

  function norm(s) {
    return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/c\+\+/g, "cpp").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function distance(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }

  var entries = nodes.map(function (n) { return { node: n, label: n.label, type: n.type, desc: n.title && n.title !== n.label ? n.title : TYPE[n.type] + (n.meta ? ", " + n.meta : "") }; })
    .concat(PAGES.map(function (p) { return { page: p, label: p.label, type: "page", desc: p.lede }; }));
  entries.forEach(function (e) {
    var src = e.node || e.page;
    e.strong = norm(src.label + " " + (src.title || "") + " " + (src.keys || "")).split(" ");
    e.weak = norm((src.lede || "") + " " + (src.points || []).join(" ") + " " + (src.meta || "")).split(" ");
  });

  function scoreOf(e, tokens) {
    var total = 0;
    tokens.forEach(function (t) {
      var best = 0, i, w;
      for (i = 0; i < e.strong.length && best < 3; i++) {
        w = e.strong[i];
        if (w === t) best = 3;
        else if (t.length >= 2 && w.indexOf(t) === 0) best = Math.max(best, 2);
        else if (t.length >= 5 && Math.abs(w.length - t.length) <= 2 && distance(w, t) <= (t.length >= 8 ? 2 : 1)) best = Math.max(best, 1.2);
      }
      if (!best) {
        for (i = 0; i < e.weak.length; i++) {
          w = e.weak[i];
          if (w === t || (t.length >= 4 && w.indexOf(t) === 0)) { best = 0.6; break; }
        }
      }
      total += best;
    });
    return total;
  }

  function find(q) {
    var all = norm(q).split(" ").filter(Boolean);
    var tokens = all.filter(function (t) { return STOP.indexOf(t) === -1; });
    if (!tokens.length) tokens = all;
    if (!tokens.length) return [];
    var order = { work: 0, skill: 1, place: 2, page: 3 };
    return entries.map(function (e) { return { e: e, s: scoreOf(e, tokens) }; })
      .filter(function (r) { return r.s >= 1.2; })
      .sort(function (a, b) { return b.s - a.s || order[a.e.type] - order[b.e.type]; })
      .slice(0, 6).map(function (r) { return r.e; });
  }

  var found = [], active = -1;

  function close() {
    results.hidden = true;
    results.textContent = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    found = [];
    active = -1;
  }

  function mark(i) {
    active = i;
    Array.prototype.forEach.call(results.children, function (li, j) {
      li.classList.toggle("is-active", j === i);
      li.setAttribute("aria-selected", String(j === i));
    });
    if (i >= 0) input.setAttribute("aria-activedescendant", "map-result-" + i);
  }

  function open() {
    var q = input.value.trim();
    if (q.length < 2) { close(); return; }
    found = find(q);
    results.textContent = "";
    if (!found.length) {
      var none = document.createElement("li");
      none.className = "search__empty";
      none.setAttribute("role", "option");
      none.setAttribute("aria-disabled", "true");
      none.textContent = "No match. Try a skill, a project or a place.";
      results.appendChild(none);
    }
    found.forEach(function (e, i) {
      var li = document.createElement("li");
      li.className = "search__item";
      li.id = "map-result-" + i;
      li.setAttribute("role", "option");
      li.innerHTML = "<span class=\"glyph glyph--" + e.type + "\" aria-hidden=\"true\"></span><span class=\"search__label\">" + esc(e.label) + "</span><span class=\"search__desc\">" + esc(e.desc) + "</span>";
      li.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
      li.addEventListener("click", function () { choose(i); });
      results.appendChild(li);
    });
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
    mark(found.length ? 0 : -1);
  }

  function choose(i) {
    var e = found[i];
    if (!e) return;
    input.value = "";
    close();
    if (e.node) {
      select(e.node, { user: true, center: true });
    } else if (e.page.href.charAt(0) === "#") {
      var target = document.querySelector(e.page.href);
      if (target) target.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth" });
    } else {
      window.location.href = e.page.href;
    }
  }

  if (input && results) {
    input.addEventListener("input", open);
    input.addEventListener("focus", function () { if (input.value.trim().length >= 2) open(); });
    input.addEventListener("blur", function () { setTimeout(close, 120); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" && found.length) { e.preventDefault(); mark((active + 1) % found.length); }
      else if (e.key === "ArrowUp" && found.length) { e.preventDefault(); mark((active - 1 + found.length) % found.length); }
      else if (e.key === "Enter") { e.preventDefault(); choose(active >= 0 ? active : 0); }
      else if (e.key === "Escape") { input.value = ""; close(); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      root.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "nearest" });
      input.focus({ preventScroll: true });
    });
  }

  /* ---------------------------------------------------------------- Keyboard on the graph */

  var ORDER = ["skill", "work", "place"];

  function describe(n) {
    if (!live) return;
    var names = n.links.map(function (l) { return l.label; });
    live.textContent = TYPE[n.type] + ": " + n.label + ". Connected to " + (names.length > 4 ? names.slice(0, 4).join(", ") + " and " + (names.length - 4) + " more" : names.join(", ")) + ". Press Enter to read it.";
  }

  stage.addEventListener("focus", function () {
    var keyboard = true;
    try { keyboard = stage.matches(":focus-visible"); } catch (err) { keyboard = true; }
    if (!keyboard) return;
    kbdNode = selected || byId.humanoids;
    apply();
    describe(kbdNode);
  });

  stage.addEventListener("blur", function () {
    kbdNode = null;
    apply();
  });

  stage.addEventListener("keydown", function (e) {
    var cur = kbdNode || selected || byId.humanoids, next = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      var list = row(cur.type), i = list.indexOf(cur) + (e.key === "ArrowRight" ? 1 : -1);
      next = list[Math.max(0, Math.min(list.length - 1, i))];
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      var li = ORDER.indexOf(cur.type) + (e.key === "ArrowDown" ? 1 : -1);
      if (li >= 0 && li < ORDER.length) {
        var linked = cur.links.filter(function (n) { return n.type === ORDER[li]; });
        var pool = linked.length ? linked : row(ORDER[li]);
        next = pool.reduce(function (best, n) { return !best || Math.abs(n.x - cur.x) < Math.abs(best.x - cur.x) ? n : best; }, null);
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(cur, { user: true });
      return;
    } else {
      return;
    }
    e.preventDefault();
    if (next) {
      kbdNode = next;
      apply();
      center(next, true);
      describe(next);
    }
  });

  /* ---------------------------------------------------------------- The signal wave

     While a node is in focus, a wave keeps running through its thread: the node fires,
     signals travel its first connections and arrive together, then travel the second hop.
     Each arrival ripples the node it reaches. After a short rest the node fires again. */

  var T1 = 0.75, T2 = 0.75, REST = 0.6; // seconds: first hop, second hop, rest
  var raf = 0, last = 0, lastSpawn = 0, visible = true;

  function ease(p) { return 0.5 - 0.5 * Math.cos(Math.PI * p); }

  function finish(l) {
    l.done = true;
    l.e.lit.removeAttribute("stroke-dasharray");
    l.e.lit.removeAttribute("stroke-dashoffset");
  }

  function drawWave(now) {
    if (!wave.focus) return;
    var tau = (now - wave.start) / 1000;
    var cycle = (wave.two ? T1 + T2 : T1) + REST;
    var phase = tau % cycle;

    wave.lit.forEach(function (l) {
      var e = l.e, len = e.len, t0 = l.hop === 1 ? 0 : T1, dur = l.hop === 1 ? T1 : T2;
      // First pass only: draw the line in behind the signal.
      if (!l.done) {
        var q = Math.max(0, Math.min(1, (tau - t0) / dur));
        e.lit.setAttribute("stroke-dasharray", len.toFixed(1) + " " + len.toFixed(1));
        e.lit.setAttribute("stroke-dashoffset", (l.dir * len * (1 - ease(q))).toFixed(1));
        if (q >= 1) finish(l);
      }
      // The signal: one short bright dash that runs the length of the path.
      var p = (phase - t0) / dur;
      if (p > 0 && p < 1) {
        var dash = Math.min(0.45 * len, 30 * k);
        var head = ease(p) * (len + dash);
        e.flow.setAttribute("stroke-dasharray", dash.toFixed(1) + " " + (len + dash + 20).toFixed(1));
        e.flow.setAttribute("stroke-dashoffset", (l.dir > 0 ? dash - head : head - len).toFixed(1));
        e.flow.setAttribute("opacity", Math.min(1, 5 * p, 5 * (1 - p)).toFixed(2));
      } else {
        e.flow.setAttribute("opacity", 0);
      }
    });

    nodes.forEach(function (n) {
      var hop = wave.hops[n.id];
      if (hop == null) return;
      var arrive = hop === 0 ? 0 : hop === 1 ? T1 : T1 + T2;
      var since = tau < arrive ? -1 : (tau - arrive) % cycle;
      if (since >= 0 && since < 0.9) {
        var u = since / 0.9, out = 1 - (1 - u) * (1 - u);
        n.ring.setAttribute("r", (n.r + (3 + (hop === 0 ? 20 : 12) * out) * k).toFixed(1));
        n.ring.setAttribute("opacity", ((1 - u) * (1 - u) * (hop === 0 ? 0.9 : 0.7)).toFixed(2));
      } else {
        n.ring.setAttribute("opacity", 0);
      }
      if (since >= 0 && since < 0.4) n.shape.setAttribute("transform", "scale(" + (1 + 0.45 * (1 - since / 0.4)).toFixed(3) + ")");
      else n.shape.removeAttribute("transform");
    });
  }

  // A stray signal somewhere outside the lit thread, so the rest of the network stays alive.
  function spawn() {
    var pool = edges.filter(function (e) { return !e.on; });
    if (!pool.length) return;
    var edge = pool[Math.floor(Math.random() * pool.length)];
    pulses.push({ edge: edge, t: 0, dur: 900 + Math.random() * 500, reverse: Math.random() < 0.5, el: svgEl("circle", { class: "map__pulse" }, gPulses) });
  }

  function settle() {
    pulses.forEach(function (p) { p.el.remove(); });
    pulses = [];
    wave.lit.forEach(function (l) {
      if (!l.done) finish(l);
      l.e.flow.setAttribute("opacity", 0);
    });
    nodes.forEach(function (n) {
      n.ring.setAttribute("opacity", 0);
      n.shape.removeAttribute("transform");
    });
  }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || motion.matches) {
      settle();
      return;
    }
    var dt = last ? Math.min(64, now - last) : 16;
    last = now;
    if (now - lastSpawn > 800) {
      lastSpawn = now;
      spawn();
    }
    pulses = pulses.filter(function (p) {
      p.t += dt / p.dur;
      if (p.t >= 1 || p.edge.on) { p.el.remove(); return false; }
      var at = p.edge.el.getPointAtLength((p.reverse ? 1 - p.t : p.t) * p.edge.len);
      p.el.setAttribute("r", (2.2 * k).toFixed(2));
      p.el.setAttribute("cx", at.x.toFixed(1));
      p.el.setAttribute("cy", at.y.toFixed(1));
      p.el.setAttribute("opacity", (0.7 * Math.sin(Math.PI * p.t)).toFixed(2));
      return true;
    });
    drawWave(now);
    raf = requestAnimationFrame(frame);
  }

  function run() {
    if (!raf && visible && !document.hidden && !motion.matches) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) run();
    }).observe(root);
  }
  document.addEventListener("visibilitychange", run);
  if (motion.addEventListener) motion.addEventListener("change", run);

  /* ---------------------------------------------------------------- Panning on narrow screens */

  function fades() {
    if (!scroller) return;
    var max = scroller.scrollWidth - scroller.clientWidth;
    scroller.classList.toggle("can-left", scroller.scrollLeft > 4);
    scroller.classList.toggle("can-right", scroller.scrollLeft < max - 4);
  }
  if (scroller) scroller.addEventListener("scroll", fades, { passive: true });

  /* ---------------------------------------------------------------- Start */

  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  window.addEventListener("resize", resize);

  function fromHash() {
    var m = /^#map\/([\w-]+)$/.exec(window.location.hash);
    return m && byId[m[1]];
  }

  var deep = fromHash();
  var first = deep || byId.sereact;
  resize();
  render(first);

  function begin() {
    if (!selected) select(first, { center: true });
  }

  // Points on the drawn network, in pixels from the top left of the map: clustered on the nodes
  // and spread along the connections. The fly-through (flight.js) lands the hero's points here.
  function targets(count) {
    var x = new Float32Array(count), y = new Float32Array(count), seed = 17, i = 0;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var onNodes = Math.floor(count * 0.42), each = Math.max(1, Math.floor(onNodes / nodes.length));
    nodes.forEach(function (n) {
      for (var c = 0; c < each && i < count; c++, i++) {
        var a = rnd() * 6.283, r = Math.sqrt(rnd()) * (n.r + 2.5 * k);
        x[i] = (n.x + Math.cos(a) * r) / k;
        y[i] = (n.y + Math.sin(a) * r) / k;
      }
    });
    var total = edges.reduce(function (sum, e) { return sum + e.len; }, 0), left = count - i;
    edges.forEach(function (e) {
      var share = Math.round(left * e.len / total);
      for (var c = 0; c < share && i < count; c++, i++) {
        var at = e.el.getPointAtLength(rnd() * e.len);
        x[i] = at.x / k;
        y[i] = at.y / k;
      }
    });
    for (; i < count; i++) { // rounding leftovers go to the nodes
      var n = nodes[i % nodes.length];
      x[i] = n.x / k;
      y[i] = n.y / k;
    }
    return { x: x, y: y };
  }

  var revealed = false;

  // Show the network (once). Called when the fly-through lands, or by the fallback below.
  function reveal() {
    if (revealed) return;
    revealed = true;
    if (!svg.classList.contains("is-waiting")) { begin(); return; }
    svg.classList.remove("is-waiting");
    svg.classList.add("is-landing");
    setTimeout(function () {
      svg.classList.remove("is-landing");
      begin();
    }, 650);
  }

  window.MapGraph = { svg: svg, stage: stage, targets: targets, reveal: reveal };

  if (deep || motion.matches || !window.IntersectionObserver) {
    revealed = true;
    begin();
    if (deep) root.scrollIntoView({ block: "center" });
  } else if (document.querySelector("[data-flight]")) {
    // The hero's points fly here and land (flight.js), which reveals the map. If that never
    // happens, show it anyway once it has been fully on screen for a moment.
    svg.classList.add("is-waiting");
    center(first, false);
    var net = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      net.disconnect();
      setTimeout(reveal, 1600);
    }, { threshold: 0.98 });
    net.observe(stage);
  } else {
    // The first time the map scrolls into view the network assembles in time order,
    // left to right, and then the first wave fires.
    svg.classList.add("is-waiting");
    nodes.forEach(function (n) {
      n.el.style.setProperty("--d", Math.round(n.x / W * 900 + (n.type === "work" ? 0 : 140)) + "ms");
    });
    edges.forEach(function (e) {
      e.el.style.setProperty("--d", Math.round(Math.max(e.a.x, e.b.x) / W * 900 + 260) + "ms");
    });
    center(first, false);
    var seen = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      seen.disconnect();
      svg.classList.remove("is-waiting");
      svg.classList.add("is-building");
      revealed = true;
      setTimeout(function () {
        svg.classList.remove("is-building");
        begin();
      }, 1700);
    }, { threshold: 0.3 });
    seen.observe(stage);
  }

  window.addEventListener("hashchange", function () {
    var n = fromHash();
    if (n) {
      select(n, { center: true });
      root.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "center" });
    }
  });
  run();
})();
