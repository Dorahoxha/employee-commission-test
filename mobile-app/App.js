import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Platform, Pressable, RefreshControl,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View
} from 'react-native';

const API = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000')).replace(/\/$/, '');
// Fixed choices for fictional training accounts only. Production uses authenticated identity.
const DEMO_EMPLOYEES = [
  { id: 1, name: 'John Smith' },
  { id: 2, name: 'Maya Reed' }
];
const money = (cents) => cents == null ? '—' : '$' + (Number(cents) / 100).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
const pct = (bps) => bps == null ? '—' : (bps / 100) + '%';
const monthLabel = (value) => new Date(value + '-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
const shiftMonth = (value, n) => {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(year, month - 1 + n, 1);
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2,'0');
};

async function get(path) {
  const response = await fetch(API + path);
  if (!response.ok) throw new Error('Server returned ' + response.status);
  return response.json();
}

function Badge({status, deferred}) {
  const pending = status === 'pending' || status === 'missing_rule';
  const text = status === 'processed' ? 'Recorded' : status === 'missing_rule' ? 'Rule needed' : pending ? 'Awaiting payment' : deferred ? 'Deferred · eligible' : 'Eligible';
  return <View style={[s.badge, pending ? s.badgeAmber : s.badgeGreen]}><Text style={[s.badgeText, {color: pending ? '#884F0E' : '#145F4B'}]}>{text}</Text></View>;
}

function Line({label,value,last=false}) {
  return <View style={[s.line, !last && s.lineBorder]}><Text style={s.lineLabel}>{label}</Text><Text style={s.lineValue}>{value}</Text></View>;
}

function Card({children, style}) {
  return <View style={[s.card, style]}>{children}</View>;
}

function JobCard({job,onPress}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'View ' + job.job_code} onPress={onPress} style={({pressed})=>[s.job,pressed && {opacity:.74}]}>
    <View style={s.jobTop}><View style={{flex:1,marginRight:12}}><Text style={s.jobCode}>{job.job_code}  ·  {job.business_unit}</Text><Text style={s.jobTitle}>{job.description}</Text></View><Text style={s.jobAmount}>{money(job.commission_cents)}</Text></View>
    <View style={s.jobBottom}><Badge status={job.status} deferred={job.is_deferred}/><Text style={s.small}>{job.status==='pending' ? money(job.outstanding_cents)+' due' : 'View breakdown  ›'}</Text></View>
  </Pressable>;
}

export default function App() {
  const [employeeId,setEmployeeId] = useState(1);
  const [period,setPeriod] = useState('2026-12');
  const [tab,setTab] = useState('Overview');
  const [selected,setSelected] = useState(null);
  const [summary,setSummary] = useState(null);
  const [history,setHistory] = useState([]);
  const [filter,setFilter] = useState('All');
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);

  useEffect(()=>{
    let active=true;
    setLoading(true); setError('');
    Promise.all([
      get('/employees/'+employeeId+'/summary?period='+period),
      get('/employees/'+employeeId+'/history')
    ]).then(([data,recorded])=>{ if(active){setSummary(data);setHistory(recorded);} })
      .catch(e=>{if(active){setError(e.message);setSummary(null);}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[employeeId,period,revision]);

  const refresh=useCallback(()=>setRevision(n=>n+1),[]);
  const navigate=(next)=>{setSelected(null);setTab(next);};
  const changePeriod = (amount) => {
    setSelected(null);
    setLoading(true);
    setError('');
    setSummary(null);
    setPeriod(p => shiftMonth(p, amount));
  };
  const changeEmployee = (nextId) => {
    if (nextId === employeeId) return;
    setSelected(null);
    setTab('Overview');
    setFilter('All');
    setLoading(true);
    setError('');
    setSummary(null);
    setHistory([]);
    setEmployeeId(nextId);
  };
  const download=async()=>{
    try{await Linking.openURL(API+'/employees/'+employeeId+'/statement?period='+period);}
    catch(e){Alert.alert('Unable to open statement','Check the backend connection and try again.');}
  };

  const visibleJobs=(summary?.jobs || []).filter(j=>filter==='All'||(filter==='Pending' ? ['pending','missing_rule'].includes(j.status) : ['eligible','processed'].includes(j.status)));
  const job = summary?.jobs.find(j=>j.invoice_id===selected);
  const initials=summary?.employee.full_name.split(' ').map(n=>n[0]).slice(0,2).join('') || (employeeId===2?'MR':'JS');

  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="dark-content" backgroundColor="#F4F6F8"/>
    <View style={s.header}>
      <View style={s.brandRow}><View style={s.logo}><Text style={s.logoText}>C</Text></View><View><Text style={s.brand}>Commission Portal</Text><Text style={s.small}>Employee self-service</Text></View></View>
      <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
    </View>
    <View style={s.demoSwitcher}>
      <Text style={s.demoLabel}>Demo employee</Text>
      <View style={s.demoChoices}>
        {DEMO_EMPLOYEES.map(employee => (
          <Pressable key={employee.id} accessibilityRole="button"
            accessibilityState={{selected: employeeId === employee.id}}
            onPress={() => changeEmployee(employee.id)}
            style={[s.demoChoice, employeeId === employee.id && s.demoChoiceActive]}>
            <Text style={[s.demoChoiceText, employeeId === employee.id && s.demoChoiceTextActive]}>
              {employee.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
    <View style={s.periodRow}>
      <Pressable accessibilityLabel="Previous month" onPress={()=>changePeriod(-1)} style={s.periodButton}><Text style={s.arrow}>‹</Text></Pressable>
      <Text style={s.periodTitle}>{monthLabel(period)}</Text>
      <Pressable accessibilityLabel="Next month" onPress={()=>changePeriod(1)} style={s.periodButton}><Text style={s.arrow}>›</Text></Pressable>
    </View>
    {!summary && !error ? <View style={s.center}><ActivityIndicator size="large" color="#1A6959"/><Text style={s.small}>Loading commission data…</Text></View>
    : error ? <View style={s.center}><Text style={s.title}>Can't connect to the API</Text><Text style={[s.small,{textAlign:'center'}]}>{error} · {API}</Text><Pressable onPress={refresh} style={s.primary}><Text style={s.primaryText}>Retry</Text></Pressable></View>
    : <ScrollView style={{flex:1}} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor="#1A6959"/>}>
      {job ? <>
        <Pressable onPress={()=>setSelected(null)} style={{marginBottom:12}}><Text style={s.link}>‹ Back to jobs</Text></Pressable>
        <Text style={s.eyebrow}>{job.job_code} · {job.business_unit}</Text><Text style={s.title}>{job.description}</Text>
        <View style={{marginVertical:10,alignItems:'flex-start'}}><Badge status={job.status} deferred={job.is_deferred}/></View>
        <View style={s.hero}><Text style={s.heroLabel}>{job.status==='pending'?'Potential commission':'Calculated commission'}</Text><Text style={s.heroValue}>{money(job.commission_cents)}</Text><Text style={s.heroSub}>{pct(job.rate_bps)} × {money(job.commission_basis_cents)} commission basis</Text></View>
        <Text style={s.sectionTitle}>Calculation breakdown</Text>
        <Card>
          <Line label="Invoice subtotal" value={money(job.subtotal_cents)}/>
          <Line label="Material costs" value={money(job.material_cost_cents)}/>
          <Line label="Commission basis" value={money(job.commission_basis_cents)}/>
          <Line label="Applied rate" value={pct(job.rate_bps)}/>
          <Line label="Calculated amount" value={money(job.commission_cents)} last/>
        </Card>
        <Text style={s.sectionTitle}>Payment and eligibility</Text>
        <Card>
          <Line label="Completed on" value={job.completed_on}/>
          <Line label="Customer payments" value={money(job.paid_cents)}/>
          <Line label="Outstanding balance" value={money(job.outstanding_cents)}/>
          <Line label="Fully paid on" value={job.fully_paid_on || 'Not yet paid'}/>
          <Line label="Eligibility date" value={job.eligibility_on || 'Pending'} last/>
        </Card>
        {job.is_deferred && <View style={s.notice}><Text style={s.noticeText}>Completed in an earlier period. This commission became eligible in the selected period after the invoice was fully paid.</Text></View>}
        {job.status==='pending' && <View style={s.notice}><Text style={s.noticeText}>This is an estimate, not an approved commission. A full payment is required before it is eligible.</Text></View>}
      </> : tab==='Overview' ? <>
        <Text style={s.eyebrow}>{summary.employee.role}</Text>
        <Text style={s.title}>Hello, {summary.employee.full_name.split(' ')[0]}.</Text>
        <Text style={s.subtitle}>Your commission activity at a glance.</Text>
        <View style={s.hero}>
          <Text style={s.heroLabel}>Eligible commission</Text><Text style={s.heroValue}>{money(summary.eligible_cents)}</Text>
          <View style={s.heroDivider}/>
          <View style={s.heroRow}><Text style={s.heroSub}>Current-period jobs</Text><Text style={s.heroNumber}>{money(summary.current_job_cents)}</Text></View>
          <View style={s.heroRow}><Text style={s.heroSub}>Deferred from earlier jobs</Text><Text style={s.heroNumber}>{money(summary.deferred_cents)}</Text></View>
        </View>
        <View style={s.tiles}>
          <Card style={s.tile}><Text style={s.small}>Pending estimate</Text><Text style={[s.tileValue,{color:'#925B13'}]}>{money(summary.pending_cents)}</Text><Text style={s.tileHint}>Awaiting payment</Text></Card>
          <Card style={s.tile}><Text style={s.small}>Previous month</Text><Text style={s.tileValue}>{money(summary.previous_period_processed_cents)}</Text><Text style={s.tileHint}>Recorded commission</Text></Card>
        </View>
        <Pressable onPress={download} style={s.primary} accessibilityRole="button"><Text style={s.primaryText}>Generate statement</Text><Text style={s.primaryText}>↗</Text></Pressable>
        <View style={s.sectionRow}><Text style={s.sectionTitle}>Commission activity</Text><Pressable onPress={()=>navigate('Jobs')}><Text style={s.link}>View all</Text></Pressable></View>
        {summary.jobs.length===0 && <Card><Text style={s.small}>No eligible or pending jobs for this period.</Text></Card>}
        {summary.jobs.slice(0,4).map(j=><JobCard key={j.invoice_id} job={j} onPress={()=>setSelected(j.invoice_id)}/>)}
      </> : tab==='Jobs' ? <>
        <Text style={s.title}>Your jobs</Text><Text style={s.subtitle}>Explore individual commission calculations.</Text>
        <View style={s.filters}>{['All','Eligible','Pending'].map(f=><Pressable key={f} onPress={()=>setFilter(f)} style={[s.filter,filter===f&&s.filterActive]}><Text style={[s.filterText,filter===f&&s.filterTextActive]}>{f}</Text></Pressable>)}</View>
        {visibleJobs.length===0?<Card><Text style={s.small}>No matching jobs.</Text></Card>:visibleJobs.map(j=><JobCard key={j.invoice_id} job={j} onPress={()=>setSelected(j.invoice_id)}/>)}
      </> : <>
        <Text style={s.title}>Commission history</Text><Text style={s.subtitle}>Recorded amounts and applied rates from previous processing cycles.</Text>
        {history.length===0&&<Card><Text style={s.small}>No processed commission records.</Text></Card>}
        {history.map(h=><Card key={h.invoice_id}><View style={s.jobTop}><View style={{flex:1}}><Text style={s.jobCode}>{h.job_code} · {monthLabel(h.period_start.slice(0,7))}</Text><Text style={s.jobTitle}>{h.description}</Text></View><Text style={s.jobAmount}>{money(h.commission_cents)}</Text></View><Line label="Recorded rate" value={pct(h.applied_rate_bps)}/><Line label="Eligibility date" value={h.eligibility_on} last/></Card>)}
      </>}
      <Text style={s.footer}>Training prototype · fictional data · not an official paystub</Text>
    </ScrollView>}
    <View style={s.nav}>{['Overview','Jobs','History'].map((t,i)=><Pressable key={t} onPress={()=>navigate(t)} accessibilityRole="tab" accessibilityState={{selected:tab===t}} style={s.navItem}><View style={[s.navIcon,tab===t&&s.navIconActive]}><Text style={[s.navGlyph,tab===t&&{color:'#166A57'}]}>{['▦','▤','◷'][i]}</Text></View><Text style={[s.navText,tab===t&&{color:'#166A57',fontWeight:'700'}]}>{t}</Text></Pressable>)}</View>
  </SafeAreaView>;
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F4F6F8',paddingTop:Platform.OS==='android'?StatusBar.currentHeight:0},
  header:{paddingHorizontal:20,paddingVertical:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center',backgroundColor:'#FFFFFF',borderBottomWidth:1,borderBottomColor:'#E5EAF0'},
  brandRow:{flexDirection:'row',alignItems:'center',gap:10},logo:{width:35,height:35,borderRadius:10,backgroundColor:'#173B43',alignItems:'center',justifyContent:'center'},logoText:{color:'white',fontSize:21,fontWeight:'800'},
  brand:{fontSize:15,fontWeight:'800',color:'#162D37'},avatar:{width:37,height:37,borderRadius:20,backgroundColor:'#E3F0EB',alignItems:'center',justifyContent:'center'},avatarText:{color:'#166A57',fontWeight:'800'},
  demoSwitcher:{paddingHorizontal:20,paddingTop:10,paddingBottom:2,backgroundColor:'#F4F6F8'},
  demoLabel:{fontSize:11,color:'#60727C',fontWeight:'600',marginBottom:6},
  demoChoices:{flexDirection:'row',gap:8},
  demoChoice:{flex:1,alignItems:'center',borderWidth:1,borderColor:'#D6E0E3',borderRadius:10,paddingVertical:8,backgroundColor:'#FFFFFF'},
  demoChoiceActive:{backgroundColor:'#173B43',borderColor:'#173B43'},
  demoChoiceText:{fontSize:12,fontWeight:'700',color:'#45626B'},
  demoChoiceTextActive:{color:'#FFFFFF'},
  periodRow:{paddingHorizontal:20,paddingVertical:10,flexDirection:'row',justifyContent:'space-between',alignItems:'center',backgroundColor:'#F4F6F8'},
  periodButton:{width:39,height:36,borderRadius:12,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E3E9ED',alignItems:'center',justifyContent:'center'},arrow:{fontSize:28,lineHeight:30,color:'#29434B'},periodTitle:{fontSize:14,fontWeight:'700',color:'#28434B'},
  content:{padding:20,paddingTop:9,paddingBottom:24},eyebrow:{fontSize:11,letterSpacing:1.1,fontWeight:'700',textTransform:'uppercase',color:'#50715D'},title:{fontSize:27,fontWeight:'800',color:'#142D36',letterSpacing:-.8},subtitle:{marginTop:6,marginBottom:16,fontSize:14,lineHeight:20,color:'#576977'},
  hero:{backgroundColor:'#173B43',borderRadius:20,padding:20,marginBottom:12},heroLabel:{fontSize:13,color:'#C6E1DB',fontWeight:'600'},heroValue:{fontSize:43,color:'#FFFFFF',fontWeight:'800',letterSpacing:-1.6,marginTop:5,marginBottom:8},heroDivider:{height:1,backgroundColor:'#FFFFFF30',marginVertical:8},heroRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginVertical:5},heroSub:{fontSize:12,color:'#C6E1DB',flexShrink:1},heroNumber:{fontWeight:'700',fontSize:14,color:'#FFFFFF',marginLeft:8},
  tiles:{flexDirection:'row',gap:10},tile:{flex:1,padding:14},tileValue:{fontSize:23,fontWeight:'800',color:'#173B43',letterSpacing:-.6,marginVertical:4},tileHint:{fontSize:10.5,color:'#6D7F86'},card:{padding:15,backgroundColor:'#FFFFFF',borderRadius:14,borderWidth:1,borderColor:'#E4EAEE',marginBottom:10},
  small:{fontSize:12,color:'#60727C',lineHeight:17},sectionTitle:{fontSize:17,fontWeight:'800',color:'#172F39',marginTop:12,marginBottom:11},sectionRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},link:{color:'#166A57',fontWeight:'700',fontSize:13},
  primary:{paddingVertical:14,paddingHorizontal:17,borderRadius:12,backgroundColor:'#176A58',flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginVertical:4},primaryText:{color:'#FFFFFF',fontSize:14,fontWeight:'700'},
  job:{backgroundColor:'#FFFFFF',borderRadius:14,borderWidth:1,borderColor:'#E4EAEE',padding:14,marginBottom:10},jobTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},jobCode:{fontSize:10.5,color:'#6D7F86',fontWeight:'600',marginBottom:5},jobTitle:{fontSize:14,color:'#20373F',fontWeight:'700',lineHeight:19},jobAmount:{fontSize:17,color:'#173B43',fontWeight:'800',letterSpacing:-.4},jobBottom:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:5,marginTop:12},
  badge:{borderRadius:20,paddingHorizontal:9,paddingVertical:5},badgeText:{fontSize:10.5,fontWeight:'700'},badgeGreen:{backgroundColor:'#E4F4ED'},badgeAmber:{backgroundColor:'#FFF1D9'},
  line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:10,gap:10},lineLabel:{flex:1,fontSize:12,color:'#64757D'},lineValue:{fontSize:13,color:'#213D45',fontWeight:'700',textAlign:'right'},lineBorder:{borderBottomWidth:1,borderBottomColor:'#EDF0F2'},notice:{padding:14,backgroundColor:'#E4F4ED',borderRadius:12,marginVertical:8},noticeText:{color:'#245C4D',fontSize:12,lineHeight:19},
  filters:{flexDirection:'row',gap:8,marginBottom:14},filter:{borderWidth:1,borderColor:'#D6E0E3',borderRadius:20,paddingHorizontal:14,paddingVertical:8},filterActive:{backgroundColor:'#173B43',borderColor:'#173B43'},filterText:{fontSize:12,color:'#45626B',fontWeight:'700'},filterTextActive:{color:'white'},
  nav:{backgroundColor:'white',borderTopWidth:1,borderTopColor:'#E1E7E9',flexDirection:'row',justifyContent:'space-around',paddingVertical:9},navItem:{flex:1,alignItems:'center',gap:3},navIcon:{width:41,height:32,borderRadius:14,alignItems:'center',justifyContent:'center'},navIconActive:{backgroundColor:'#E3F0EB'},navGlyph:{fontSize:23,color:'#68818B'},navText:{fontSize:11,color:'#68818B'},footer:{fontSize:10.5,color:'#7A8B90',textAlign:'center',marginTop:13},center:{flex:1,justifyContent:'center',alignItems:'center',gap:12,padding:25}
});
