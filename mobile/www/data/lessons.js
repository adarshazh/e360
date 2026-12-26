/* e360 NEBOSH Diploma: course map + lessons.
   To release a lesson: add an object to LESSONS with the next day number.
   Topic numbers follow the NEBOSH Level 6 International Diploma syllabus. */

window.COURSE = { units: [
 { id:'id1', code:'DI1', color:'#2b4c9b', title:'Workplace health and safety principles',
   blurb:'How health and safety is regulated, led, managed and improved: law, culture, competence, risk, monitoring and professional practice.',
   assess:'Assessed by an assignment with workplace-based and reflective tasks.',
   los:[
    {n:1, t:'Health and safety information, law and external influences', topics:[
      {n:'1.1',t:'Socio-legal models'},{n:'1.2',t:'Enforcement'},{n:'1.3',t:'The International Labour Organization: conventions and recommendations'},{n:'1.4',t:'Non-governmental bodies and health and safety standards'},{n:'1.5',t:'Third parties'},{n:'1.6',t:'Insurers'}]},
    {n:2, t:'Culture, leadership and behaviour', topics:[
      {n:'2.1',t:'Organisational structures'},{n:'2.2',t:'Leadership'},{n:'2.3',t:'Consultation'},{n:'2.4',t:'Health and safety cultures and behavioural change programmes'},{n:'2.5',t:'Traditional and proactive safety management'},{n:'2.6',t:'Risk perception'},{n:'2.7',t:'Human failures and factors'}]},
    {n:3, t:'Competence', topics:[
      {n:'3.1',t:'Competence, training, information and supervision'},{n:'3.2',t:'High reliability organisations'}]},
    {n:4, t:'Risk management', topics:[
      {n:'4.1',t:'Hazard identification and techniques'},{n:'4.2',t:'Managing health and safety risks'},{n:'4.3',t:'Risk management'}]},
    {n:5, t:'Monitoring, measuring and loss causation', topics:[
      {n:'5.1',t:'Loss causation and quantitative analysis of data'},{n:'5.2',t:'Measuring and monitoring'}]},
    {n:6, t:'Professional skills', topics:[{n:'6.1',t:'Professional skills'}]},
    {n:7, t:'Strategy, CSR and organisational change', topics:[
      {n:'7.1',t:'Societal factors'},{n:'7.2',t:'Corporate social responsibility'},{n:'7.3',t:'Organisational changes'}]},
    {n:8, t:'Contractors and supply chains', topics:[{n:'8.1',t:'Contractors and supply chains'}]}
   ]},
 { id:'id2', code:'DI2', color:'#1f6f64', title:'Controlling workplace health issues',
   blurb:'Occupational health services, hazardous substances, physical agents, ergonomics and welfare.',
   assess:'Assessed by a case study.',
   los:[{n:9, t:'Workplace health issues', topics:[
      {n:'9.1',t:'Occupational health and safety services'},{n:'9.2',t:'Mental ill health, wellbeing, workplace violence and lone working'},{n:'9.3',t:'Health surveillance'},{n:'9.4',t:'Hazardous substances'},{n:'9.5',t:'Health risks from hazardous substances'},{n:'9.6',t:'Epidemiology and toxicology'},{n:'9.7',t:'Asbestos'},{n:'9.8',t:'Ventilation and PPE'},{n:'9.9',t:'Hazardous substance monitoring'},{n:'9.10',t:'Biological agents'},{n:'9.11',t:'Noise'},{n:'9.12',t:'Vibration'},{n:'9.13',t:'Radiation'},{n:'9.14',t:'Musculoskeletal issues and manual handling'},{n:'9.15',t:'Workplace temperatures and welfare arrangements'}]}]},
 { id:'id3', code:'DI3', color:'#a24f33', title:'Controlling workplace safety issues',
   blurb:'Safe working environments, fire and explosion, work equipment, electricity, construction and transport.',
   assess:'Assessed by a case study.',
   los:[{n:10, t:'Workplace safety issues', topics:[
      {n:'10.1',t:'Safe working environment'},{n:'10.2',t:'Confined spaces'},{n:'10.3',t:'Fire and explosion'},{n:'10.4',t:'Fire'},{n:'10.5',t:'Dangerous substances'},{n:'10.6',t:'Work equipment and machinery maintenance'},{n:'10.7',t:'Work equipment'},{n:'10.8',t:'Machinery'},{n:'10.9',t:'Mobile work equipment and lifting equipment'},{n:'10.10',t:'Electricity'},{n:'10.11',t:'Construction, work at height, demolition and excavation'},{n:'10.12',t:'Workplace transport and work-related driving'}]}]}
]};

window.LESSONS_V = "808ee48dfb";
window.REFS_V = "65fe1c8efc";
window.LESSONS = [{"id":"d1","day":1,"date":"2026-12-19","unit":"id1","topic":"1.1","topicTitle":"Socio-legal models","lo":1,"mins":70,"title":"Socio-legal models","dek":"Why health and safety needs law, the two ways that law can be written, and what happens when an employer's duty of care fails.","v":"8458f854a1","fc":[[40,0,"Three limitations of using law to set standards","Minimum compliance only; good performers can be undercut; it needs inspectors, courts and resources to enforce."],[40,1,"Goal-setting legislation","Sets the objective and leaves the dutyholder to decide how, often qualified by \"so far as is reasonably practicable\"."],[40,2,"Example of prescriptive law","PUWER reg. 26: specific measures against mobile equipment rolling over."],[40,3,"Why PUWER reg. 8 is a hybrid","The duty to inform is fixed; what counts as \"adequate\" is a judgement."],[40,4,"How EU directives work","Binding on the result; each member state chooses the form and methods."],[40,5,"The two no-fault models","Employers' schemes (insurance funded by employers) and social insurance (run by the state)."],[40,6,"Four elements of negligence","Duty of care, breach, damage caused by the breach, foreseeable harm."],[40,7,"Special or general: future loss of earnings?","General damages."]],"hasCase":6,"audio":{"def":"h","voices":{"h":{"label":"US female"}}}},{"id":"d2","day":2,"date":"2026-12-20","unit":"id1","topic":"1.2","topicTitle":"Enforcement","lo":1,"mins":45,"title":"Enforcement","dek":"Why enforcement is needed, how regulators move from advice to prosecution, and the principles behind the UK’s HSE Enforcement Policy Statement.","v":"dec64392db","fc":[],"hasCase":5,"audio":{"def":"h","voices":{"h":{"label":"US female"}}}},{"id":"d3","day":3,"date":"2026-12-22","unit":"id1","topic":"1.3","topicTitle":"The International Labour Organization: conventions and recommendations","lo":1,"mins":60,"title":"The International Labour Organization","dek":"How the ILO sets international labour standards, the difference between conventions and recommendations, and what C155, R164, C187 and R197 ask of governments, employers and workers.","v":"49ec5e41a7","fc":[[34,0,"When was the ILO founded, and when did it join the UN?","1919, under the Treaty of Versailles; it became a UN specialised agency in 1946."],[34,1,"Who sits in a member State’s Conference delegation?","Two government delegates, one employers’ delegate and one workers’ delegate."],[34,2,"Convention or recommendation: which can be ratified?","Only conventions. Recommendations give non-binding guidance."],[34,3,"Deadline to submit a new instrument to the national authority","12 months, or 18 in exceptional cases."],[34,4,"What changed in 2022?","A safe and healthy working environment became a fundamental principle; C155 and C187 became fundamental conventions."],[34,5,"C155: right to withdraw from danger","Article 13 protects the worker; Article 19(f) stops the employer requiring a return until remedial action is taken."],[34,6,"The three building blocks of C187","A national policy, a national system and a national programme."],[34,7,"Which recommendations go with C155 and C187?","R164 supplements C155; R197 supplements C187."]],"hasCase":5,"audio":{"def":"h","voices":{"h":{"label":"US female"}}}}];
