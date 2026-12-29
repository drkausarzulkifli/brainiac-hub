<?php
declare(strict_types=1);
require dirname(__DIR__).'/brainiac-private/bootstrap.php';
$action=$_GET['action']??'session';
$method=$_SERVER['REQUEST_METHOD'];

$backupTables=[
    'hub_users','hub_state','hub_audit','hub_rate','hub_writes',
    'hub_hr_settings','hub_staff_attendance','hub_leave_balances','hub_staff_leaves',
    'hub_medical_allowance_balances','hub_medical_claims',
    'hub_staff_payroll_profiles','hub_payroll_runs','hub_payslips'
];
function getBackupToken(array $config): string {
    $cfgToken=trim((string)($config['backup_token']??''));
    if(strlen($cfgToken)>=32)return $cfgToken;
    $tokenFile=dirname(__DIR__).'/brainiac-private/backup_token.txt';
    if(is_file($tokenFile)){
        $fileToken=trim((string)@file_get_contents($tokenFile));
        if(strlen($fileToken)>=32)return $fileToken;
    }
    return '';
}
function streamDatabaseBackup(PDO $pdo, array $backupTables, string $format, string $actorName, string $actorEmail): void {
    if(!in_array($format,['sql','json'],true))fail(422,'Format sandaran tidak sah. Pilih sql atau json.');
    if(function_exists('set_time_limit'))@set_time_limit(120);
    $my=malaysiaNow();
    try{$tz=new DateTimeZone('Asia/Kuala_Lumpur');$fileStamp=(new DateTimeImmutable('now',$tz))->format('Ymd_His');}catch(Throwable){$fileStamp=gmdate('Ymd_His');}
    for($lvl=ob_get_level();$lvl>0;$lvl--){if(!@ob_end_clean())break;}
    header('X-Content-Type-Options: nosniff');
    $qId=fn(string $id): string => '`'.str_replace('`','``',$id).'`';
    if($format==='json'){
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Disposition: attachment; filename="BrainiacHub_Backup_'.$fileStamp.'.json"');
        $meta=[
            'app'=>'Brainiac Hub',
            'exported_at'=>$my['iso'],
            'timezone'=>'Asia/Kuala_Lumpur',
            'exported_by'=>['name'=>$actorName,'email'=>$actorEmail],
            'note'=>'Untuk pemulihan penuh termasuk kata laluan log masuk, gunakan fail sandaran .sql di phpMyAdmin.',
            'tables'=>$backupTables
        ];
        echo "{\n\"meta\": ".json_encode($meta,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR).",\n\"tables\": {\n";
        $tTotal=count($backupTables);
        foreach($backupTables as $tIdx=>$tbl){
            echo json_encode($tbl,JSON_THROW_ON_ERROR).": [\n";
            $stmt=query('SELECT * FROM '.$qId($tbl));
            $first=true;
            while($row=$stmt->fetch(PDO::FETCH_ASSOC)){
                if($tbl==='hub_users'&&array_key_exists('password_hash',$row))$row['password_hash']='[REDACTED]';
                if(!$first)echo ",\n";
                echo json_encode($row,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
                $first=false;
            }
            $stmt->closeCursor();
            echo "\n]".($tIdx<$tTotal-1?",\n":"\n");
        }
        echo "}\n}\n";
        exit;
    }
    $driver=$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    header('Content-Type: application/sql; charset=utf-8');
    header('Content-Disposition: attachment; filename="BrainiacHub_Backup_'.$fileStamp.'.sql"');
    echo "-- Brainiac Hub Full Database Backup\n";
    echo "-- Generated: ".$my['iso']." (Asia/Kuala_Lumpur)\n";
    echo "-- Exported by: ".str_replace(["\r","\n"],' ',$actorName)." <".str_replace(["\r","\n"],' ',$actorEmail).">\n";
    echo "-- Driver: ".$driver."\n\n";
    if($driver==='mysql'){
        echo "SET NAMES utf8mb4;\n";
        echo "SET FOREIGN_KEY_CHECKS = 0;\n";
        echo "SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\n\n";
    }
    $qVal=function($val) use ($pdo): string {
        if($val===null)return 'NULL';
        if(is_int($val)||is_float($val))return (string)$val;
        return $pdo->quote((string)$val);
    };
    foreach($backupTables as $tbl){
        echo "-- --------------------------------------------------------\n";
        echo "-- Table: ".$tbl."\n";
        echo "-- --------------------------------------------------------\n";
        if($driver==='mysql'){
            $createRow=query('SHOW CREATE TABLE '.$qId($tbl))->fetch(PDO::FETCH_NUM);
            if($createRow&&isset($createRow[1])){
                echo "DROP TABLE IF EXISTS ".$qId($tbl).";\n";
                echo $createRow[1].";\n\n";
            }
        }else{
            $createSql=query("SELECT sql FROM sqlite_master WHERE type='table' AND name=?",[$tbl])->fetchColumn();
            if($createSql){
                echo "DROP TABLE IF EXISTS ".$qId($tbl).";\n";
                echo $createSql.";\n\n";
            }
        }
        $stmt=query('SELECT * FROM '.$qId($tbl));
        $cols=null;$batch=[];$batchBytes=0;
        $flushBatch=function() use (&$batch,&$batchBytes,&$cols,$tbl,$qId): void {
            if(!$batch)return;
            echo "INSERT INTO ".$qId($tbl)." (".implode(', ',array_map($qId,$cols)).") VALUES\n".implode(",\n",$batch).";\n";
            $batch=[];$batchBytes=0;
        };
        while($row=$stmt->fetch(PDO::FETCH_ASSOC)){
            if($cols===null)$cols=array_keys($row);
            $vals=[];
            foreach($cols as $col)$vals[]=$qVal($row[$col]);
            $tuple='('.implode(', ',$vals).')';
            if($batch&&($batchBytes+strlen($tuple)>524288||count($batch)>=50))$flushBatch();
            $batch[]=$tuple;
            $batchBytes+=strlen($tuple);
        }
        $stmt->closeCursor();
        $flushBatch();
        echo "\n";
    }
    if($driver==='mysql')echo "SET FOREIGN_KEY_CHECKS = 1;\n";
    exit;
}

if($method==='GET' && $action==='session') {
    $u=user(false);reply(['csrf'=>$_SESSION['csrf'],'user'=>$u?publicUser($u):null]);
}
if($method==='POST' && $action==='cron_backup_export') {
    limit('cron_backup:'.($_SERVER['REMOTE_ADDR']??''),10);
    $expected=getBackupToken($config);
    if($expected==='')fail(503,'Token auto-backup belum dijana oleh Admin.');
    $provided=trim((string)($_SERVER['HTTP_X_BACKUP_TOKEN']??''));
    if($provided===''||!hash_equals($expected,$provided))fail(403,'Token auto-backup tidak sah.');
    ensureHrTables();
    $raw=file_get_contents('php://input');
    $cb=$raw?json_decode($raw,true):[];
    $format=strtolower(trim((string)($cb['format']??'sql')));
    if(!in_array($format,['sql','json'],true))$format='sql';
    audit('cron_backup_export',['format'=>$format,'tables'=>count($backupTables)],'cron');
    streamDatabaseBackup($pdo,$backupTables,$format,'Auto-Backup Scheduler','cron@brainiachub.io');
}
if($method==='POST') {csrf();$b=body();}
elseif($method!=='GET') fail(405,'Kaedah tidak dibenarkan.');
if($method==='POST' && $action==='setup') {
    limit('setup:'.($_SERVER['REMOTE_ADDR']??''),5);
    $secret=(string)($config['setup_token']??'');
    if(strlen($secret)<32||str_contains($secret,'REPLACE_')||!hash_equals($secret,(string)($b['token']??'')))fail(403,'Kod pemasangan tidak sah.');
    [$email,$name]=identity([...$b,'role'=>'admin']);$hash=password((string)($b['password']??''));
    $pdo->beginTransaction();query('SELECT id FROM hub_state WHERE id=1'.lockSuffix())->fetch();
    if((int)query('SELECT COUNT(*) FROM hub_users')->fetchColumn()>0){$pdo->rollBack();fail(409,'Pemasangan sudah selesai. Sila log masuk.');}
    $id=uid();query('INSERT INTO hub_users(id,email,name,role,password_hash,created_at) VALUES(?,?,?,?,?,?)',[$id,$email,$name,'admin',$hash,stamp()]);audit('setup',[],$id);$pdo->commit();reply(['ok'=>true]);
}
if($method==='POST' && $action==='login') {
    $email=strtolower(trim((string)($b['email']??'')));
    limit('ip:'.($_SERVER['REMOTE_ADDR']??''),30);limit('email:'.$email,8);
    $u=query('SELECT * FROM hub_users WHERE email=?',[$email])->fetch();
    $valid=password_verify((string)($b['password']??''),$u['password_hash']??'$2y$12$0xosv0RZ9bHPgeQArSpI4u6ZYK1yA6hRTvXBqBS1KR5Wgc.0eyVJm');
    if(!$u||!$valid||!(int)$u['active']){audit('login_failed',['email'=>substr($email,0,190),'ip'=>$_SERVER['REMOTE_ADDR']??'','ua'=>substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,160)]);fail(401,'Emel atau kata laluan tidak tepat.');}
    session_regenerate_id(true);$_SESSION=['uid'=>$u['id'],'version'=>(int)$u['version'],'started'=>time(),'seen'=>time(),'csrf'=>bin2hex(random_bytes(32))];
    audit('login');reply(['user'=>publicUser($u),'csrf'=>$_SESSION['csrf']]);
}
$u=user();
if($method==='POST' && $action==='logout') {audit('logout');$_SESSION=[];session_destroy();setcookie(session_name(),'', ['expires'=>time()-3600,'path'=>'/','secure'=>!$local,'httponly'=>true,'samesite'=>'Strict']);reply(['ok'=>true]);}
if($method==='POST' && $action==='password') {
    limit('password:'.$u['id'],8);
    if(!password_verify((string)($b['current']??''),$u['password_hash']))fail(422,'Kata laluan semasa tidak tepat.');
    $hash=password((string)($b['password']??''));
    query('UPDATE hub_users SET password_hash=?,version=version+1,must_change=0 WHERE id=?',[$hash,$u['id']]);
    $_SESSION['version']=(int)$u['version']+1;session_regenerate_id(true);audit('password_changed');reply(['ok'=>true]);
}
if((int)$u['must_change'])fail(403,'Tukar kata laluan sementara dahulu.');
if($method==='GET' && $action==='state') {
    $s=query('SELECT * FROM hub_state WHERE id=1')->fetch();
    if(!$s) fail(503,'Skema pangkalan data belum tersedia.');
    reply(['revision'=>(int)$s['revision'],'data'=>json_decode($s['payload'],false,64,JSON_THROW_ON_ERROR)]);
}
if($method==='POST' && $action==='state') {
    $next=$b['data']??null;$base=$b['base']??null;$rev=$b['revision']??null;$request=$b['requestId']??'';
    $access=['sessions'=>['admin','teacher','therapist'],'plans'=>['admin','teacher'],'enquiries'=>['admin'],'studentProfiles'=>['admin','teacher','therapist'],'staffProfiles'=>['admin'],'datedBookings'=>['admin','teacher','therapist'],'weeklyBookings'=>['admin'],'classNotes'=>['admin','teacher'],'assessments'=>['admin','therapist'],'therapyNotes'=>['admin','therapist'],'progressReports'=>['admin','teacher','therapist']];
    $validateVal=static function(mixed $val,int $depth=0) use (&$validateVal): void {
        if($depth>8)fail(422,'Struktur rekod terlalu dalam.');
        if($val===null||is_bool($val)||is_int($val))return;
        if(is_float($val)){if(!is_finite($val))fail(422,'Nilai nombor tidak sah.');return;}
        if(is_string($val)){if(strlen($val)>65535)fail(422,'Medan teks melebihi had saiz maksimum.');return;}
        if(is_array($val)){
            if(count($val)>500)fail(422,'Senarai dalam rekod melebihi had maksimum.');
            foreach($val as $k=>$v){
                if(is_string($k)&&strlen($k)>128)fail(422,'Nama medan dalam rekod terlalu panjang.');
                $validateVal($v,$depth+1);
            }
            return;
        }
        fail(422,'Jenis data rekod tidak sah.');
    };
    $validateState=static function($obj) use ($access,$validateVal){
        if(!is_array($obj)||array_diff(array_keys($obj),array_keys($access))||array_diff(array_keys($access),array_keys($obj)))fail(422,'Struktur rekod tidak sah.');
        foreach($obj as $collection=>$rows){
            if(!is_array($rows)||!array_is_list($rows)||count($rows)>20000)fail(422,'Koleksi rekod tidak sah.');
            $ids=[];foreach($rows as $r){
                if(!is_array($r)||count($r)>60)fail(422,'Rekod tidak sah.');
                $key=$collection==='datedBookings'?'key':'id';
                if(!isset($r[$key])||(!is_string($r[$key])&&!is_int($r[$key]))||isset($ids[(string)$r[$key]]))fail(422,'ID rekod kosong atau berulang.');
                if(!preg_match($key==='key'?'/^[A-Za-z0-9_.:%!\x27()*-]{1,600}$/D':'/^[A-Za-z0-9_.:-]{1,100}$/D',(string)$r[$key]))fail(422,'Format ID rekod tidak sah.');
                foreach($r as $rk=>$rv){
                    if(!is_string($rk)||!preg_match('/^[A-Za-z0-9_.-]{1,64}$/D',$rk))fail(422,'Nama medan rekod tidak sah.');
                    $validateVal($rv,0);
                }
                $ids[(string)$r[$key]]=true;
            }
        }
    };
    if(!is_int($rev)||!preg_match('/^[a-f0-9-]{32,36}$/D',$request))fail(422,'Struktur rekod tidak sah.');
    $validateState($next);
    if($base!==null)$validateState($base);
    // Preserve JSON objects such as studentNotes:{}; associative decoding alone turns them into [].
    $rawBody=json_decode(file_get_contents('php://input'),false,64,JSON_THROW_ON_ERROR);
    $rawState=$rawBody->data;
    $rawBase=($base!==null&&isset($rawBody->base)&&$rawBody->base instanceof stdClass)?$rawBody->base:null;
    $payload=json_encode($rawState,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);$digest=hash('sha256',$payload);
    $pdo->beginTransaction();$current=query('SELECT * FROM hub_state WHERE id=1'.lockSuffix())->fetch();
    $u=user();
    $receipt=query('SELECT * FROM hub_writes WHERE id=?',[$request])->fetch();
    if($receipt){
        $pdo->rollBack();
        if($receipt['actor']!==$u['id']||!hash_equals($receipt['digest'],$digest))fail(409,'ID permintaan telah digunakan.');
        $resp=['ok'=>true,'revision'=>(int)$receipt['revision']];
        if((int)$current['revision']===(int)$receipt['revision']){
            $resp['data']=json_decode($current['payload'],false,64,JSON_THROW_ON_ERROR);
        }
        reply($resp);
    }
    $currentRev=(int)$current['revision'];
    if($currentRev===$rev){
        $before=json_decode($current['payload'],true,64,JSON_THROW_ON_ERROR);$changes=[];
        foreach($access as $key=>$roles){
            if($before[$key]===$next[$key])continue;
            if(!in_array($u['role'],$roles,true)){$pdo->rollBack();fail(403,'Peranan anda tidak boleh mengubah '.$key.'.');}
            // Legacy sessions can hold clinical notes: restrict changes to those fields by discipline.
            if($key==='sessions'&&$u['role']!=='admin'){
                $old=[];foreach($before[$key] as $r)$old[(string)$r['id']]=$r;
                if(count($before[$key])!==count($next[$key])){$pdo->rollBack();fail(403,'Gunakan kalendar untuk mengurus sesi.');}
                foreach($next[$key] as $r){$o=$old[(string)$r['id']]??null;$allowed=['attendance','status','replacement'];if(($o['programme']??'')==='EIP'?$u['role']==='teacher':$u['role']==='therapist')$allowed[]='note';$mask=array_flip($allowed);if(!$o||array_diff_key($r,$mask)!==array_diff_key($o,$mask)){$pdo->rollBack();fail(403,'Perubahan sesi ini tidak dibenarkan.');}}
            }
            if(in_array($key,['assessments','progressReports'],true)&&$u['role']!=='admin'){
                $nextIds=[];foreach($next[$key] as $r)$nextIds[(string)$r['id']]=true;
                foreach($before[$key] as $r){if(!isset($nextIds[(string)$r['id']])){$pdo->rollBack();fail(403,'Hanya Admin boleh memadam rekod atau draf tersimpan.');}}
            }
            $changes[]=$key;
        }
        $newRev=$currentRev+1;
        query('UPDATE hub_state SET revision=?,payload=? WHERE id=1',[$newRev,$payload]);
        query('INSERT INTO hub_writes(id,actor,digest,revision,created_at) VALUES(?,?,?,?,?)',[$request,$u['id'],$digest,$newRev,stamp()]);
        audit('records_saved',['collections'=>$changes,'revision'=>$newRev]);$pdo->commit();reply(['ok'=>true,'revision'=>$newRev]);
    }
    if(!$rawBase){$pdo->rollBack();fail(409,'Data telah dikemas kini oleh pengguna lain. Simpan salinan catatan anda, kemudian muat semula halaman sebelum meneruskan.');}
    $eq=static function(mixed $a,mixed $b) use (&$eq): bool {
        if($a===$b)return true;
        if((is_int($a)&&is_float($b))||(is_float($a)&&is_int($b)))return (float)$a===(float)$b;
        if($a instanceof stdClass&&$b instanceof stdClass){
            $ka=get_object_vars($a);$kb=get_object_vars($b);
            if(count($ka)!==count($kb))return false;
            foreach($ka as $k=>$v){if(!array_key_exists($k,$kb)||!$eq($v,$kb[$k]))return false;}
            return true;
        }
        if(is_array($a)&&is_array($b)){
            if(count($a)!==count($b))return false;
            foreach($a as $i=>$v){if(!array_key_exists($i,$b)||!$eq($v,$b[$i]))return false;}
            return true;
        }
        return false;
    };
    $mergeLedger=static function(array $bArr,array $cArr,array $nArr) use ($eq): ?array {
        $toMap=static function(array $rows): ?array {
            $m=[];foreach($rows as $r){
                if(!($r instanceof stdClass))return null;
                $k=isset($r->sourceKey)?((string)$r->sourceKey.'|'.(string)($r->programme??'')):(isset($r->id)?(string)$r->id:'');
                if($k===''||isset($m[$k]))return null;
                $m[$k]=$r;
            }
            return $m;
        };
        $bm=$toMap($bArr);$cm=$toMap($cArr);$nm=$toMap($nArr);
        if($bm===null||$cm===null||$nm===null)return null;
        $out=[];$seen=[];
        foreach($nm as $k=>$nv){
            if(!isset($cm[$k])&&!isset($bm[$k])){$out[]=$nv;$seen[$k]=true;}
        }
        $keys=array_unique(array_merge(array_keys($cm),array_keys($nm),array_keys($bm)));
        foreach($keys as $k){
            if(isset($seen[$k]))continue;
            $ib=$bm[$k]??null;$ic=$cm[$k]??null;$in=$nm[$k]??null;
            if(($ib===null&&$in===null)||($ib!==null&&$in!==null&&$eq($ib,$in))){if($ic!==null)$out[]=$ic;}
            elseif(($ib===null&&$ic===null)||($ib!==null&&$ic!==null&&$eq($ib,$ic))){if($in!==null)$out[]=$in;}
            elseif(($ic===null&&$in===null)||($ic!==null&&$in!==null&&$eq($ic,$in))){if($ic!==null)$out[]=$ic;}
            else return null;
        }
        return $out;
    };
    $mergeObj=static function(stdClass $bObj,stdClass $cObj,stdClass $nObj,string $col,int $depth=0) use (&$mergeObj,$mergeLedger,$eq): ?stdClass {
        $bv=get_object_vars($bObj);$cv=get_object_vars($cObj);$nv=get_object_vars($nObj);
        $props=array_unique(array_merge(array_keys($cv),array_keys($nv),array_keys($bv)));
        $res=new stdClass();
        foreach($props as $p){
            $hb=array_key_exists($p,$bv);$hc=array_key_exists($p,$cv);$hn=array_key_exists($p,$nv);
            $vb=$hb?$bv[$p]:null;$vc=$hc?$cv[$p]:null;$vn=$hn?$nv[$p]:null;
            if($hb===$hn&&(!$hb||$eq($vb,$vn))){if($hc)$res->$p=$vc;}
            elseif($hb===$hc&&(!$hb||$eq($vb,$vc))){if($hn)$res->$p=$vn;}
            elseif($hc===$hn&&(!$hc||$eq($vc,$vn))){if($hc)$res->$p=$vc;}
            elseif($depth===0&&$hb&&$hc&&$hn&&$vb instanceof stdClass&&$vc instanceof stdClass&&$vn instanceof stdClass&&in_array($p,['studentNotes','attendance'],true)){
                $sub=$mergeObj($vb,$vc,$vn,$col,1);if($sub===null)return null;$res->$p=$sub;
            }elseif($depth===0&&$col==='studentProfiles'&&$p==='sessionLedger'&&is_array($vb)&&is_array($vc)&&is_array($vn)){
                $ml=$mergeLedger($vb,$vc,$vn);if($ml===null)return null;$res->$p=$ml;
            }else return null;
        }
        return $res;
    };
    $currObj=json_decode($current['payload'],false,64,JSON_THROW_ON_ERROR);
    $mergedObj=new stdClass();$changes=[];
    foreach($access as $col=>$roles){
        $keyField=$col==='datedBookings'?'key':'id';
        $bRows=$rawBase->$col??[];$cRows=$currObj->$col??[];$nRows=$rawState->$col??[];
        if($eq($bRows,$nRows)){$mergedObj->$col=$cRows;continue;}
        if(!in_array($u['role'],$roles,true)){$pdo->rollBack();fail(403,'Peranan anda tidak boleh mengubah '.$col.'.');}
        $toKeyMap=static function(array $rows) use ($keyField): array {
            $m=[];foreach($rows as $r){$m[(string)$r->$keyField]=$r;}return $m;
        };
        $bm=$toKeyMap($bRows);$cm=$toKeyMap($cRows);$nm=$toKeyMap($nRows);
        $mergedList=[];$handled=[];
        // Preserve newly prepended items (e.g. unshifted classNotes) at the front.
        foreach($nm as $k=>$nv){
            if(!isset($bm[$k])&&!isset($cm[$k])){
                if($col==='sessions'&&$u['role']!=='admin'){$pdo->rollBack();fail(403,'Gunakan kalendar untuk mengurus sesi.');}
                $mergedList[]=$nv;$handled[$k]=true;
            }
        }
        $allKeys=array_unique(array_merge(array_keys($cm),array_keys($nm),array_keys($bm)));
        foreach($allKeys as $k){
            if(isset($handled[$k]))continue;
            $ib=$bm[$k]??null;$ic=$cm[$k]??null;$in=$nm[$k]??null;
            if(($ib===null&&$in===null)||($ib!==null&&$in!==null&&$eq($ib,$in))){
                if($ic!==null)$mergedList[]=$ic;
                continue;
            }
            if($col==='sessions'&&$u['role']!=='admin'){
                if($ib===null||$in===null){$pdo->rollBack();fail(403,'Gunakan kalendar untuk mengurus sesi.');}
                $oArr=(array)$ib;$rArr=(array)$in;$allowed=['attendance','status','replacement'];
                if(($oArr['programme']??'')==='EIP'?$u['role']==='teacher':$u['role']==='therapist')$allowed[]='note';
                $mask=array_flip($allowed);
                if(array_diff_key($rArr,$mask)!==array_diff_key($oArr,$mask)){$pdo->rollBack();fail(403,'Perubahan sesi ini tidak dibenarkan.');}
            }
            if(in_array($col,['assessments','progressReports'],true)&&$u['role']!=='admin'&&$ic!==null&&$in===null){
                $pdo->rollBack();fail(403,'Hanya Admin boleh memadam rekod atau draf tersimpan.');
            }
            if(($ib===null&&$ic===null)||($ib!==null&&$ic!==null&&$eq($ib,$ic))){
                if($in!==null)$mergedList[]=$in;
            }elseif(($ic===null&&$in===null)||($ic!==null&&$in!==null&&$eq($ic,$in))){
                if($ic!==null)$mergedList[]=$ic;
            }elseif($ib!==null&&$ic!==null&&$in!==null){
                $mergedRec=$mergeObj($ib,$ic,$in,$col);
                if($mergedRec===null){$pdo->rollBack();fail(409,'Rekod yang sama telah dikemas kini oleh pengguna lain. Simpan salinan catatan anda, kemudian muat semula halaman sebelum meneruskan.');}
                $mergedList[]=$mergedRec;
            }else{
                $pdo->rollBack();fail(409,'Rekod yang sama telah dikemas kini oleh pengguna lain. Simpan salinan catatan anda, kemudian muat semula halaman sebelum meneruskan.');
            }
        }
        $mergedObj->$col=$mergedList;
        if(!$eq($cRows,$mergedList))$changes[]=$col;
    }
    $newRev=$currentRev+1;
    $mergedPayload=json_encode($mergedObj,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    query('UPDATE hub_state SET revision=?,payload=? WHERE id=1',[$newRev,$mergedPayload]);
    query('INSERT INTO hub_writes(id,actor,digest,revision,created_at) VALUES(?,?,?,?,?)',[$request,$u['id'],$digest,$newRev,stamp()]);
    audit('records_saved',['collections'=>$changes,'revision'=>$newRev,'merged'=>true]);$pdo->commit();
    reply(['ok'=>true,'revision'=>$newRev,'data'=>$mergedObj,'merged'=>true]);
}
function requirePermanentStaff(array $user): void {
    if(($user['role']??'')==='therapist') {
        fail(403,'Modul HR & Penggajian khas untuk Guru dan Admin sahaja. Terapis sambilan tidak memerlukan modul ini.');
    }
}
// HR Settings (Public to permanent staff for center coordinates, admin for saving)
if($method==='GET' && $action==='hr_settings') {
    requirePermanentStaff($u);
    ensureHrTables();
    $s=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    reply(['settings'=>$s?:[]]);
}
if($method==='POST' && $action==='hr_settings_save') {
    if($u['role']!=='admin')fail(403,'Akses Admin diperlukan.');
    ensureHrTables();
    $name=trim((string)($b['center_name']??'Beruntung Brainiac'));
    $ssm=trim((string)($b['center_ssm']??'202503030392 (003694359-M)'));
    $epf=trim((string)($b['epf_employer_no']??''));
    $socso=trim((string)($b['socso_employer_no']??''));
    $lat=(float)($b['latitude']??3.36965100);
    $lon=(float)($b['longitude']??101.57162700);
    $radius=max(10,(int)($b['geofence_radius_meters']??100));
    $shift=max(1.0,(float)($b['shift_hours']??8.50));
    $payDay=min(31,max(1,(int)($b['pay_day']??27)));
    query('UPDATE hub_hr_settings SET center_name=?,center_ssm=?,epf_employer_no=?,socso_employer_no=?,latitude=?,longitude=?,geofence_radius_meters=?,shift_hours=?,pay_day=?,updated_at=? WHERE id=1',
        [$name,$ssm,$epf,$socso,$lat,$lon,$radius,$shift,$payDay,stamp()]);
    audit('hr_settings_updated',['lat'=>$lat,'lon'=>$lon,'radius'=>$radius],$u['id']);
    reply(['ok'=>true,'message'=>'Tetapan HR & Geofencing berjaya dikemas kini.']);
}

// Attendance & Geofencing Endpoints
if($method==='GET' && $action==='clock_status') {
    requirePermanentStaff($u);
    ensureHrTables();
    $my=malaysiaNow();
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $rec=query('SELECT * FROM hub_staff_attendance WHERE user_id=? AND work_date=? ORDER BY created_at DESC LIMIT 1',[$u['id'],$my['date']])->fetch();
    reply([
        'today'=>$my['date'],
        'currentTime'=>$my['time'],
        'settings'=>$settings,
        'record'=>$rec?:null,
        'status'=>!$rec?'not_clocked_in':(empty($rec['clock_out'])?'clocked_in':'clocked_out')
    ]);
}
if($method==='POST' && $action==='clock_in') {
    requirePermanentStaff($u);
    ensureHrTables();
    $my=malaysiaNow();
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $existing=query('SELECT * FROM hub_staff_attendance WHERE user_id=? AND work_date=? AND clock_out IS NULL LIMIT 1',[$u['id'],$my['date']])->fetch();
    if($existing) fail(409,'Anda sudah Clock In hari ini pada '.substr($existing['clock_in'],11,5).'. Sila Clock Out apabila tamat syif.');
    
    $isMobile=!empty($b['is_mobile']);
    $lat=isset($b['latitude'])&&$b['latitude']!==''?(float)$b['latitude']:null;
    $lon=isset($b['longitude'])&&$b['longitude']!==''?(float)$b['longitude']:null;
    if(!$isMobile && $u['role']!=='admin') {
        fail(422,'Wajib menggunakan telefon pintar staf untuk Clock In dengan pengesahan GPS premis.');
    }
    if(($lat===null || $lon===null) && $u['role']!=='admin') {
        fail(422,'Lokasi GPS tidak dikesan. Sila hidupkan Location Services (GPS) pada telefon pintar anda.');
    }

    $dist=0;
    $allowedRadius=(int)($settings['geofence_radius_meters']??100);
    if($lat!==null && $lon!==null) {
        $cLat=(float)($settings['latitude']??3.36965100);
        $cLon=(float)($settings['longitude']??101.57162700);
        $dist=haversineDistanceMeters($lat,$lon,$cLat,$cLon);
        if($dist>$allowedRadius && $u['role']!=='admin') {
            fail(422,"Anda berada di luar lingkungan pusat ($dist meter). Clock In hanya dibenarkan dalam lingkungan {$allowedRadius}m dari Beruntung Brainiac.");
        }
    }

    $loc=trim((string)($b['location']??'Pusat'));
    $note=trim((string)($b['note']??''));
    if(strlen($note)>1000)fail(422,'Catatan terlalu panjang.');
    $status=((int)str_replace(':','',$my['time'])>900)?'Lewat':'Tepat masa';
    $id=uid();
    query('INSERT INTO hub_staff_attendance(id,user_id,user_name,user_role,work_date,clock_in,clock_out,duration_minutes,latitude,longitude,distance_meters,device_type,work_location,status,note,created_at,updated_at) VALUES(?,?,?,?,?,?,NULL,0,?,?,?,?,?,?,?,?,?)',
        [$id,$u['id'],$u['name'],$u['role'],$my['date'],$my['iso'],$lat,$lon,$dist,$isMobile?'Mobile':'Desktop',$loc,$status,$note,stamp(),stamp()]);
    audit('clock_in',['date'=>$my['date'],'time'=>$my['time'],'dist'=>$dist,'ip'=>$_SERVER['REMOTE_ADDR']??'','ua'=>substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,160)],$u['id']);
    $rec=query('SELECT * FROM hub_staff_attendance WHERE id=?',[$id])->fetch();
    reply(['ok'=>true,'record'=>$rec,'message'=>'Clock In berjaya disahkan pada '.$my['time'].' (Jarak: '.$dist.'m). Selamat bertugas!']);
}
if($method==='POST' && $action==='clock_out') {
    requirePermanentStaff($u);
    ensureHrTables();
    $my=malaysiaNow();
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $existing=query('SELECT * FROM hub_staff_attendance WHERE user_id=? AND work_date=? AND clock_out IS NULL ORDER BY created_at DESC LIMIT 1',[$u['id'],$my['date']])->fetch();
    if(!$existing){
        $any=query('SELECT * FROM hub_staff_attendance WHERE user_id=? AND work_date=? ORDER BY created_at DESC LIMIT 1',[$u['id'],$my['date']])->fetch();
        if($any&&!empty($any['clock_out']))fail(409,'Anda sudah selesai Clock Out untuk hari ini pada '.substr($any['clock_out'],11,5).'.');
        fail(404,'Tiada rekod Clock In aktif hari ini.');
    }
    $note=trim((string)($b['note']??''));
    $finalNote=$existing['note'];
    if($note!==''){$finalNote=$finalNote?($finalNote.' | '.$note):$note;}
    if(strlen($finalNote)>2000)$finalNote=substr($finalNote,0,2000);
    $inTime=strtotime($existing['clock_in']);
    $outTime=time();
    $mins=max(1,(int)round(($outTime-$inTime)/60));

    $reqMins=(int)round(((float)($settings['shift_hours']??8.50))*60);
    $wasLate=str_starts_with((string)$existing['status'],'Lewat');
    if($mins>=$reqMins){
        $status=$wasLate?'Lewat (Cukup Syif)':'Cukup Syif';
    }else{
        $status=$wasLate?'Lewat (Kurang Jam)':'Kurang Jam';
    }

    query('UPDATE hub_staff_attendance SET clock_out=?,duration_minutes=?,status=?,note=?,updated_at=? WHERE id=?',
        [$my['iso'],$mins,$status,$finalNote,stamp(),$existing['id']]);
    audit('clock_out',['date'=>$my['date'],'time'=>$my['time'],'duration'=>$mins],$u['id']);
    $rec=query('SELECT * FROM hub_staff_attendance WHERE id=?',[$existing['id']])->fetch();
    reply(['ok'=>true,'record'=>$rec,'message'=>'Clock Out berjaya direkodkan pada '.$my['time'].' ('.$status.'). Terima kasih atas khidmat anda!']);
}
if($method==='GET' && $action==='my_attendance') {
    requirePermanentStaff($u);
    ensureHrTables();
    $rows=query('SELECT * FROM hub_staff_attendance WHERE user_id=? ORDER BY work_date DESC, clock_in DESC LIMIT 90',[$u['id']])->fetchAll();
    reply(['records'=>$rows]);
}

function ensureStaffLeaveBalance(string $userId, int $year): array {
    $bal=query('SELECT * FROM hub_leave_balances WHERE user_id=? AND year=?',[$userId,$year])->fetch();
    if($bal)return $bal;
    // Automatic annual rollover (carry forward up to carry_forward_max from previous year)
    $prev=query('SELECT * FROM hub_leave_balances WHERE user_id=? AND year=?',[$userId,$year-1])->fetch();
    $carry=0.0;$carryMax=5.0;$annTot=12.0;$medTot=14.0;$hospTot=60.0;$matTot=98.0;
    if($prev){
        $carryMax=(float)$prev['carry_forward_max'];
        $rem=max(0.0,((float)$prev['annual_total']+(float)$prev['annual_carry_forward'])-(float)$prev['annual_used']);
        $carry=min($carryMax,$rem);
        $annTot=(float)$prev['annual_total'];
        $medTot=(float)$prev['medical_total'];
        $hospTot=(float)$prev['hospitalisation_total'];
        $matTot=(float)$prev['maternity_total'];
    }
    $id=uid();
    query('INSERT INTO hub_leave_balances (id,user_id,year,annual_total,annual_used,annual_carry_forward,carry_forward_max,medical_total,medical_used,hospitalisation_total,hospitalisation_used,maternity_total,maternity_used,created_at,updated_at) VALUES (?,?,?,?,0.0,?,?,?,0.0,?,0.0,?,0.0,?,?)',
        [$id,$userId,$year,$annTot,$carry,$carryMax,$medTot,$hospTot,$matTot,stamp(),stamp()]);
    return query('SELECT * FROM hub_leave_balances WHERE id=?',[$id])->fetch();
}

function ensureStaffClaimAllowance(string $userId, int $year): array {
    $bal=query('SELECT * FROM hub_medical_allowance_balances WHERE user_id=? AND year=?',[$userId,$year])->fetch();
    if($bal)return $bal;
    // Reset every 1st Jan, keeping custom annual_limit if previously set
    $prev=query('SELECT * FROM hub_medical_allowance_balances WHERE user_id=? AND year=?',[$userId,$year-1])->fetch();
    $limit=$prev?(float)$prev['annual_limit']:500.00;
    $id=uid();
    query('INSERT INTO hub_medical_allowance_balances(id,user_id,year,annual_limit,amount_used,balance,created_at,updated_at) VALUES(?,?,?,?,0.00,?,?,?)',
        [$id,$userId,$year,$limit,$limit,stamp(),stamp()]);
    return query('SELECT * FROM hub_medical_allowance_balances WHERE id=?',[$id])->fetch();
}

// Leaves & Balances (Staff)
if($method==='GET' && $action==='my_leaves') {
    requirePermanentStaff($u);
    ensureHrTables();
    $year=(int)date('Y');
    $bal=ensureStaffLeaveBalance($u['id'],$year);
    $history=query('SELECT * FROM hub_staff_leaves WHERE user_id=? ORDER BY created_at DESC LIMIT 60',[$u['id']])->fetchAll();
    reply(['balance'=>$bal,'leaves'=>$history]);
}
if($method==='POST' && $action==='apply_leave') {
    requirePermanentStaff($u);
    ensureHrTables();
    $type=trim((string)($b['leave_type']??'annual'));
    $startDate=trim((string)($b['start_date']??''));
    $endDate=trim((string)($b['end_date']??''));
    $days=max(0.5,(float)($b['days_count']??1.0));
    $reason=trim((string)($b['reason']??''));
    $attachmentUrl=trim((string)($b['attachment_url']??''));
    $attachmentName=trim((string)($b['attachment_name']??''));
    if(!in_array($type,['annual','medical','hospitalisation','maternity'],true))fail(422,'Jenis cuti tidak sah.');
    if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$startDate)||!preg_match('/^\d{4}-\d{2}-\d{2}$/',$endDate))fail(422,'Format tarikh cuti tidak sah.');
    if($endDate<$startDate)fail(422,'Tarikh akhir cuti tidak boleh lebih awal daripada tarikh mula.');
    if($reason==='')fail(422,'Sila masukkan sebab permohonan cuti.');
    if(in_array($type,['medical','hospitalisation'],true) && $attachmentUrl==='')fail(422,'Wajib memuat naik foto atau dokumen PDF sijil cuti sakit (MC) / pengesahan hospital.');
    if($attachmentUrl!==''){
        if(!preg_match('/^data:(image\/(jpeg|jpg|png|gif|webp)|application\/pdf);base64,/i',$attachmentUrl))fail(422,'Format dokumen sokongan mesti foto (JPG/PNG) atau PDF sahaja.');
        if(strlen($attachmentUrl)>9500000)fail(422,'Saiz dokumen sokongan terlalu besar. Sila pilih fail bawah 6 MB.');
    }

    $leaveYear=(int)substr($startDate,0,4);
    $bal=ensureStaffLeaveBalance($u['id'],$leaveYear);
    if($bal){
        $tot=(float)$bal[$type.'_total']+($type==='annual'?(float)$bal['annual_carry_forward']:0);
        $usd=(float)$bal[$type.'_used'];
        if(($usd+$days)>$tot)fail(422,"Baki cuti tidak mencukupi (Baki: ".($tot-$usd)." hari).");
    }
    $id=uid();
    query('INSERT INTO hub_staff_leaves(id,user_id,user_name,leave_type,start_date,end_date,days_count,reason,attachment_url,attachment_name,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$id,$u['id'],$u['name'],$type,$startDate,$endDate,$days,$reason,$attachmentUrl?:null,$attachmentName?:null,'Pending',stamp(),stamp()]);
    audit('apply_leave',['type'=>$type,'days'=>$days,'start'=>$startDate,'has_attachment'=>$attachmentUrl!==''],$u['id']);
    reply(['ok'=>true,'id'=>$id,'message'=>'Permohonan cuti berjaya dihantar dan menunggu kelulusan Pentadbir (Admin).']);
}

// Medical Claims (Staff)
if($method==='GET' && $action==='my_claims') {
    requirePermanentStaff($u);
    ensureHrTables();
    $year=(int)date('Y');
    $bal=ensureStaffClaimAllowance($u['id'],$year);
    $claims=query('SELECT * FROM hub_medical_claims WHERE user_id=? ORDER BY created_at DESC LIMIT 60',[$u['id']])->fetchAll();
    reply(['allowance'=>$bal,'claims'=>$claims]);
}
if($method==='POST' && $action==='apply_claim') {
    requirePermanentStaff($u);
    ensureHrTables();
    $treatDate=trim((string)($b['treatment_date']??''));
    $clinic=trim((string)($b['clinic_name']??''));
    $amount=round((float)($b['amount']??0),2);
    $notes=trim((string)($b['notes']??''));
    $receiptUrl=trim((string)($b['receipt_url']??''));
    $receiptName=trim((string)($b['receipt_name']??''));
    if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$treatDate))fail(422,'Format tarikh rawatan tidak sah.');
    if($clinic==='')fail(422,'Sila masukkan nama klinik/hospital.');
    if($amount<=0)fail(422,'Jumlah tuntutan mesti lebih daripada RM0.');
    if($receiptUrl==='')fail(422,'Wajib memuat naik foto atau dokumen PDF resit bil rawatan klinik.');
    if(!preg_match('/^data:(image\/(jpeg|jpg|png|gif|webp)|application\/pdf);base64,/i',$receiptUrl))fail(422,'Format resit mesti foto (JPG/PNG) atau PDF sahaja.');
    if(strlen($receiptUrl)>9500000)fail(422,'Saiz fail resit terlalu besar. Sila pilih fail bawah 6 MB.');

    $year=(int)substr($treatDate,0,4);
    $bal=ensureStaffClaimAllowance($u['id'],$year);
    $rem=(float)$bal['balance'];
    if($amount>$rem)fail(422,"Jumlah tuntutan (RM".number_format($amount,2).") melebihi baki elaun perubatan tahunan anda (Baki: RM".number_format($rem,2).").");

    $id=uid();
    query('INSERT INTO hub_medical_claims(id,user_id,user_name,year,treatment_date,clinic_name,amount,receipt_url,receipt_name,notes,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$id,$u['id'],$u['name'],$year,$treatDate,$clinic,$amount,$receiptUrl,$receiptName?:null,$notes,'Pending',stamp(),stamp()]);
    audit('apply_claim',['clinic'=>$clinic,'amount'=>$amount],$u['id']);
    reply(['ok'=>true,'id'=>$id,'message'=>'Tuntutan perubatan RM'.number_format($amount,2).' berjaya dihantar dan menunggu kelulusan Admin.']);
}

// Self-Service Payslips
if($method==='GET' && $action==='my_payslips') {
    requirePermanentStaff($u);
    ensureHrTables();
    $rows=query("SELECT p.* FROM hub_payslips p INNER JOIN hub_payroll_runs r ON p.run_id = r.id WHERE p.user_id=? AND r.status='Approved' ORDER BY p.`year_month` DESC",[$u['id']])->fetchAll();
    reply(['payslips'=>$rows]);
}

// ADMIN-ONLY ACTIONS
if($u['role']!=='admin')fail(403,'Akses Admin diperlukan.');

// Admin Attendance
if($method==='GET' && $action==='admin_attendance') {
    ensureHrTables();
    $from=trim((string)($_GET['from']??''));
    $to=trim((string)($_GET['to']??''));
    $userId=trim((string)($_GET['user_id']??''));
    $role=trim((string)($_GET['role']??''));
    $sql='SELECT * FROM hub_staff_attendance WHERE 1=1';
    $args=[];
    if($from!==''&&preg_match('/^\d{4}-\d{2}-\d{2}$/',$from)){$sql.=' AND work_date>=?';$args[]=$from;}
    if($to!==''&&preg_match('/^\d{4}-\d{2}-\d{2}$/',$to)){$sql.=' AND work_date<=?';$args[]=$to;}
    if($userId!==''&&$userId!=='all'){$sql.=' AND user_id=?';$args[]=$userId;}
    if($role!==''&&$role!=='all'){$sql.=' AND user_role=?';$args[]=$role;}
    $sql.=' ORDER BY work_date DESC, clock_in DESC LIMIT 500';
    $rows=query($sql,$args)->fetchAll();
    $users=query("SELECT id, name, role, email FROM hub_users WHERE role IN ('admin','teacher') ORDER BY name")->fetchAll();
    reply(['records'=>$rows,'users'=>$users]);
}
if($method==='POST' && $action==='admin_attendance_save') {
    ensureHrTables();
    $id=trim((string)($b['id']??''));
    $userId=trim((string)($b['user_id']??''));
    $targetUser=query('SELECT * FROM hub_users WHERE id=?',[$userId])->fetch();
    if(!$targetUser)fail(404,'Staf tidak ditemui.');
    $workDate=trim((string)($b['work_date']??''));
    if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$workDate))fail(422,'Format tarikh tidak sah (YYYY-MM-DD).');
    $clockIn=trim((string)($b['clock_in']??''));
    $clockOut=trim((string)($b['clock_out']??''));
    $loc=trim((string)($b['work_location']??'Pusat'));
    $status=trim((string)($b['status']??'Tepat masa'));
    $reason=trim((string)($b['adjustment_reason']??''));
    if($reason==='')fail(422,'Wajib memasukkan Sebab Pelarasan Manual untuk tujuan audit.');
    $note=trim((string)($b['note']??''));
    $mins=(int)($b['duration_minutes']??0);
    if($mins<=0&&$clockIn!==''&&$clockOut!==''){
        $inTs=strtotime($clockIn);$outTs=strtotime($clockOut);
        if($inTs!==false&&$outTs!==false)$mins=max(0,(int)round(($outTs-$inTs)/60));
    }
    if($id){
        $old=query('SELECT * FROM hub_staff_attendance WHERE id=?',[$id])->fetch();
        if(!$old)fail(404,'Rekod kehadiran tidak ditemui.');
        query('UPDATE hub_staff_attendance SET user_id=?,user_name=?,user_role=?,work_date=?,clock_in=?,clock_out=?,duration_minutes=?,work_location=?,status=?,adjustment_reason=?,note=?,updated_at=? WHERE id=?',
            [$targetUser['id'],$targetUser['name'],$targetUser['role'],$workDate,$clockIn,$clockOut?:null,$mins,$loc,$status,$reason,$note,stamp(),$id]);
        audit('admin_attendance_edit',['id'=>$id,'user_id'=>$targetUser['id'],'reason'=>$reason],$u['id']);
    }else{
        $id=uid();
        query('INSERT INTO hub_staff_attendance(id,user_id,user_name,user_role,work_date,clock_in,clock_out,duration_minutes,work_location,status,adjustment_reason,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$id,$targetUser['id'],$targetUser['name'],$targetUser['role'],$workDate,$clockIn,$clockOut?:null,$mins,$loc,$status,$reason,$note,stamp(),stamp()]);
        audit('admin_attendance_add',['id'=>$id,'user_id'=>$targetUser['id'],'reason'=>$reason],$u['id']);
    }
    reply(['ok'=>true,'id'=>$id,'message'=>'Rekod kehadiran berjaya diselaraskan.']);
}
if($method==='POST' && $action==='admin_attendance_delete') {
    ensureHrTables();
    $id=trim((string)($b['id']??''));
    query('DELETE FROM hub_staff_attendance WHERE id=?',[$id]);
    audit('admin_attendance_delete',['id'=>$id],$u['id']);
    reply(['ok'=>true,'message'=>'Rekod kehadiran dipadamkan.']);
}

// Admin Leaves Management
if($method==='GET' && $action==='admin_leaves') {
    ensureHrTables();
    $year=(int)date('Y');
    $users=query("SELECT id, name, role, email FROM hub_users WHERE role IN ('admin','teacher') ORDER BY name")->fetchAll();
    foreach($users as $usr){ensureStaffLeaveBalance($usr['id'],$year);}
    $leaves=query('SELECT * FROM hub_staff_leaves ORDER BY created_at DESC LIMIT 300')->fetchAll();
    $balances=query('SELECT b.*, u.name as user_name, u.role as user_role, u.email FROM hub_leave_balances b JOIN hub_users u ON b.user_id = u.id WHERE b.year=? ORDER BY u.name',[$year])->fetchAll();
    reply(['leaves'=>$leaves,'balances'=>$balances,'users'=>$users]);
}
if($method==='POST' && $action==='admin_leave_action') {
    ensureHrTables();
    $id=trim((string)($b['id']??''));
    $actionType=trim((string)($b['action_type']??'')); // 'Approved' or 'Rejected'
    $adminNotes=trim((string)($b['admin_notes']??''));
    if(!in_array($actionType,['Approved','Rejected'],true))fail(422,'Tindakan kelulusan tidak sah.');

    $pdo->beginTransaction();
    $leave=query('SELECT * FROM hub_staff_leaves WHERE id=?'.lockSuffix(),[$id])->fetch();
    if(!$leave){$pdo->rollBack();fail(404,'Permohonan cuti tidak ditemui.');}
    if($leave['status']!=='Pending'){$pdo->rollBack();fail(409,'Permohonan ini telah disemak terdahulu.');}

    query('UPDATE hub_staff_leaves SET status=?,admin_notes=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?',
        [$actionType,$adminNotes,$u['id'],stamp(),stamp(),$id]);

    if($actionType==='Approved'){
        $year=(int)substr($leave['start_date'],0,4);
        ensureStaffLeaveBalance($leave['user_id'],$year);
        $type=$leave['leave_type'];
        $days=(float)$leave['days_count'];
        if(in_array($type,['annual','medical','hospitalisation','maternity'],true)){
            query("UPDATE hub_leave_balances SET {$type}_used={$type}_used+?,updated_at=? WHERE user_id=? AND year=?",
                [$days,stamp(),$leave['user_id'],$year]);
        }
        // Sync every date in range to attendance record with proper user role and Malaysia timezone
        $targetUser=query('SELECT role FROM hub_users WHERE id=?',[$leave['user_id']])->fetch();
        $uRole=$targetUser['role']??'teacher';
        $typeLabel=['annual'=>'Cuti Tahunan','medical'=>'Cuti Sakit (MC)','hospitalisation'=>'Cuti Hospitalisasi','maternity'=>'Cuti Bersalin'][$type]??('Cuti '.ucfirst($type));
        $curTs=strtotime($leave['start_date']);
        $endTs=strtotime($leave['end_date']);
        $guard=0;
        while($curTs!==false && $endTs!==false && $curTs<=$endTs && $guard<120){
            $dStr=date('Y-m-d',$curTs);
            $attId=uid();
            query('INSERT INTO hub_staff_attendance(id,user_id,user_name,user_role,work_date,clock_in,clock_out,duration_minutes,work_location,status,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$attId,$leave['user_id'],$leave['user_name'],$uRole,$dStr,$dStr.'T08:30:00+08:00',$dStr.'T17:00:00+08:00',0,'Cuti','Cuti',$typeLabel.' diluluskan: '.$leave['reason'],stamp(),stamp()]);
            $curTs=strtotime('+1 day',$curTs);
            $guard++;
        }
    }
    audit('admin_leave_action',['id'=>$id,'status'=>$actionType],$u['id']);
    $pdo->commit();
    reply(['ok'=>true,'message'=>'Permohonan cuti telah berjaya '.($actionType==='Approved'?'diluluskan':'ditolak').'.']);
}
if($method==='POST' && $action==='admin_leave_balance_save') {
    ensureHrTables();
    $userId=trim((string)($b['user_id']??''));
    if(!$userId||!query('SELECT id FROM hub_users WHERE id=?',[$userId])->fetch())fail(404,'Staf tidak ditemui.');
    $year=(int)($b['year']??date('Y'));
    $annTotal=max(0,(float)($b['annual_total']??12));
    $annCarry=max(0,(float)($b['annual_carry_forward']??0));
    $carryMax=max(0,(float)($b['carry_forward_max']??5));
    $medTotal=max(0,(float)($b['medical_total']??14));
    $hospTotal=max(0,(float)($b['hospitalisation_total']??60));
    $matTotal=max(0,(float)($b['maternity_total']??98));

    $bal=query('SELECT id FROM hub_leave_balances WHERE user_id=? AND year=?',[$userId,$year])->fetch();
    if($bal){
        query('UPDATE hub_leave_balances SET annual_total=?,annual_carry_forward=?,carry_forward_max=?,medical_total=?,hospitalisation_total=?,maternity_total=?,updated_at=? WHERE id=?',
            [$annTotal,$annCarry,$carryMax,$medTotal,$hospTotal,$matTotal,stamp(),$bal['id']]);
    }else{
        $id=uid();
        query('INSERT INTO hub_leave_balances(id,user_id,year,annual_total,annual_used,annual_carry_forward,carry_forward_max,medical_total,medical_used,hospitalisation_total,hospitalisation_used,maternity_total,maternity_used,created_at,updated_at) VALUES(?,?,?,?,0.0,?,?,?,0.0,?,0.0,?,0.0,?,?)',
            [$id,$userId,$year,$annTotal,$annCarry,$carryMax,$medTotal,$hospTotal,$matTotal,stamp(),stamp()]);
    }
    audit('admin_leave_balance_save',['user_id'=>$userId,'year'=>$year],$u['id']);
    reply(['ok'=>true,'message'=>'Kuota cuti staf berjaya disimpan.']);
}

// Admin Medical Claims Management
if($method==='GET' && $action==='admin_claims') {
    ensureHrTables();
    $year=(int)date('Y');
    $users=query("SELECT id, name, role, email FROM hub_users WHERE role IN ('admin','teacher') ORDER BY name")->fetchAll();
    foreach($users as $usr){ensureStaffClaimAllowance($usr['id'],$year);}
    $claims=query('SELECT * FROM hub_medical_claims ORDER BY created_at DESC LIMIT 300')->fetchAll();
    $allowances=query('SELECT b.*, u.name as user_name, u.role as user_role, u.email FROM hub_medical_allowance_balances b JOIN hub_users u ON b.user_id = u.id WHERE b.year=? ORDER BY u.name',[$year])->fetchAll();
    reply(['claims'=>$claims,'allowances'=>$allowances,'users'=>$users]);
}
if($method==='POST' && $action==='admin_claim_action') {
    ensureHrTables();
    $id=trim((string)($b['id']??''));
    $actionType=trim((string)($b['action_type']??'')); // 'Approved' or 'Rejected'
    $adminNotes=trim((string)($b['admin_notes']??''));
    if(!in_array($actionType,['Approved','Rejected'],true))fail(422,'Tindakan kelulusan tidak sah.');

    $pdo->beginTransaction();
    $claim=query('SELECT * FROM hub_medical_claims WHERE id=?'.lockSuffix(),[$id])->fetch();
    if(!$claim){$pdo->rollBack();fail(404,'Tuntutan perubatan tidak ditemui.');}
    if($claim['status']!=='Pending'){$pdo->rollBack();fail(409,'Tuntutan ini telah disemak terdahulu.');}

    query('UPDATE hub_medical_claims SET status=?,admin_notes=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?',
        [$actionType,$adminNotes,$u['id'],stamp(),stamp(),$id]);

    if($actionType==='Approved'){
        $amt=(float)$claim['amount'];
        $year=(int)$claim['year'];
        ensureStaffClaimAllowance($claim['user_id'],$year);
        query('UPDATE hub_medical_allowance_balances SET amount_used=amount_used+?, balance=CASE WHEN balance-?<0 THEN 0 ELSE balance-? END, updated_at=? WHERE user_id=? AND year=?',
            [$amt,$amt,$amt,stamp(),$claim['user_id'],$year]);
    }
    audit('admin_claim_action',['id'=>$id,'status'=>$actionType],$u['id']);
    $pdo->commit();
    reply(['ok'=>true,'message'=>'Tuntutan perubatan berjaya '.($actionType==='Approved'?'diluluskan dan ditolak daripada baki elaun staf':'ditolak').'.']);
}
if($method==='POST' && $action==='admin_claim_balance_save') {
    ensureHrTables();
    $userId=trim((string)($b['user_id']??''));
    if(!$userId||!query('SELECT id FROM hub_users WHERE id=?',[$userId])->fetch())fail(404,'Staf tidak ditemui.');
    $year=(int)($b['year']??date('Y'));
    $limit=max(0,(float)($b['annual_limit']??500.00));
    $bal=query('SELECT id, amount_used FROM hub_medical_allowance_balances WHERE user_id=? AND year=?',[$userId,$year])->fetch();
    if($bal){
        $newBal=max(0,$limit-(float)$bal['amount_used']);
        query('UPDATE hub_medical_allowance_balances SET annual_limit=?,balance=?,updated_at=? WHERE id=?',
            [$limit,$newBal,stamp(),$bal['id']]);
    }else{
        $id=uid();
        query('INSERT INTO hub_medical_allowance_balances(id,user_id,year,annual_limit,amount_used,balance,created_at,updated_at) VALUES(?,?,?,?,0.00,?,?,?)',
            [$id,$userId,$year,$limit,$limit,stamp(),stamp()]);
    }
    audit('admin_claim_balance_save',['user_id'=>$userId,'limit'=>$limit],$u['id']);
    reply(['ok'=>true,'message'=>'Had elaun perubatan tahunan staf berjaya dikemas kini.']);
}

// Admin Payroll Management
if($method==='GET' && $action==='admin_payroll_data') {
    ensureHrTables();
    $users=query("SELECT id, name, role, email FROM hub_users WHERE role IN ('admin','teacher') ORDER BY name")->fetchAll();
    $profiles=query('SELECT * FROM hub_staff_payroll_profiles')->fetchAll();
    $runs=query('SELECT * FROM hub_payroll_runs ORDER BY `year_month` DESC')->fetchAll();
    $payslips=query('SELECT * FROM hub_payslips ORDER BY `year_month` DESC, user_name ASC')->fetchAll();
    $claimsPending=query("SELECT * FROM hub_medical_claims WHERE status='Approved' AND paid_via_payroll=0 ORDER BY treatment_date DESC")->fetchAll();
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    reply(['users'=>$users,'profiles'=>$profiles,'runs'=>$runs,'payslips'=>$payslips,'approvedClaims'=>$claimsPending,'settings'=>$settings]);
}
if($method==='POST' && $action==='admin_payroll_profile_save') {
    ensureHrTables();
    $userId=trim((string)($b['user_id']??''));
    $targetUser=query('SELECT * FROM hub_users WHERE id=?',[$userId])->fetch();
    if(!$targetUser)fail(404,'Staf tidak ditemui.');

    $ic=trim((string)($b['ic_no']??''));
    $epf=trim((string)($b['epf_no']??''));
    $socso=trim((string)($b['socso_no']??''));
    $tax=trim((string)($b['income_tax_no']??''));
    $bank=trim((string)($b['bank_name']??''));
    $bankAcc=trim((string)($b['bank_acc_no']??''));
    $basic=max(0,(float)($b['basic_salary']??0.00));
    $allowance=max(0,(float)($b['fixed_allowance']??0.00));
    $travelling=max(0,round((float)($b['travelling_allowance']??0.00),2));
    $epfEeRate=(float)($b['epf_employee_rate']??11.00);
    $epfErRate=(float)($b['epf_employer_rate']??13.00);
    $socsoCat=trim((string)($b['socso_category']??'cat1'));
    $eisActive=!empty($b['eis_active'])?1:0;
    $skbbkActive=isset($b['skbbk_active'])?(!empty($b['skbbk_active'])?1:0):1;
    $pcb=max(0,(float)($b['monthly_pcb']??0.00));

    $rawOther=$b['other_deductions']??[];
    if(is_string($rawOther)){
        $trimmed=trim($rawOther);
        if($trimmed===''){
            $rawOther=[];
        }else{
            $decoded=json_decode($trimmed,true);
            $rawOther=is_array($decoded)?$decoded:null;
        }
    }
    if(!is_array($rawOther))fail(422,'Format potongan lain-lain tidak sah.');
    if(count($rawOther)>20)fail(422,'Maksimum 20 item potongan lain-lain dibenarkan.');
    $otherDeductions=[];
    foreach($rawOther as $item){
        if(!is_array($item))fail(422,'Item potongan lain-lain tidak sah.');
        $desc=trim((string)($item['description']??''));
        $amt=round((float)($item['amount']??0),2);
        if($desc==='' && $amt==0.0)continue;
        if($desc==='')fail(422,'Sila masukkan penerangan bagi setiap potongan lain-lain.');
        if(strlen($desc)>150)fail(422,'Penerangan potongan lain-lain maksimum 150 aksara.');
        if($amt<=0)fail(422,'Jumlah potongan lain-lain mesti lebih daripada RM0.00.');
        $otherDeductions[]=['description'=>$desc,'amount'=>$amt];
    }
    $otherJson=json_encode($otherDeductions,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);

    $existing=query('SELECT id FROM hub_staff_payroll_profiles WHERE user_id=?',[$userId])->fetch();
    if($existing){
        query('UPDATE hub_staff_payroll_profiles SET ic_no=?,epf_no=?,socso_no=?,income_tax_no=?,bank_name=?,bank_acc_no=?,basic_salary=?,fixed_allowance=?,travelling_allowance=?,epf_employee_rate=?,epf_employer_rate=?,socso_category=?,eis_active=?,skbbk_active=?,monthly_pcb=?,other_deductions_json=?,updated_at=? WHERE id=?',
            [$ic,$epf,$socso,$tax,$bank,$bankAcc,$basic,$allowance,$travelling,$epfEeRate,$epfErRate,$socsoCat,$eisActive,$skbbkActive,$pcb,$otherJson,stamp(),$existing['id']]);
    }else{
        $id=uid();
        query('INSERT INTO hub_staff_payroll_profiles(id,user_id,ic_no,epf_no,socso_no,income_tax_no,bank_name,bank_acc_no,basic_salary,fixed_allowance,travelling_allowance,epf_employee_rate,epf_employer_rate,socso_category,eis_active,skbbk_active,monthly_pcb,other_deductions_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$id,$userId,$ic,$epf,$socso,$tax,$bank,$bankAcc,$basic,$allowance,$travelling,$epfEeRate,$epfErRate,$socsoCat,$eisActive,$skbbkActive,$pcb,$otherJson,stamp(),stamp()]);
    }
    audit('admin_payroll_profile_save',['user_id'=>$userId,'basic'=>$basic,'other_deductions_count'=>count($otherDeductions)],$u['id']);
    reply(['ok'=>true,'message'=>'Profil gaji staf berjaya disimpan.']);
}
if($method==='POST' && $action==='admin_payroll_run_process') {
    ensureHrTables();
    $yearMonth=trim((string)($b['year_month']??date('Y-m')));
    if(!preg_match('/^\d{4}-\d{2}$/',$yearMonth))fail(422,'Format bulan tidak sah (YYYY-MM).');

    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $cutStart=$yearMonth.'-01';
    $lastDay=date('t',strtotime($cutStart));
    $payDayNum=min((int)$lastDay,max(1,(int)($settings['pay_day']??27)));
    $payDay=str_pad((string)$payDayNum,2,'0',STR_PAD_LEFT);
    $payDate=$yearMonth.'-'.$payDay;
    $cutEnd=$yearMonth.'-'.$lastDay;

    $users=query("SELECT * FROM hub_users WHERE role IN ('admin','teacher') AND active=1")->fetchAll();
    if(empty($users))fail(422,'Tiada staf guru atau admin aktif untuk diproses.');

    $pdo->beginTransaction();
    // Unmark claims already linked to this month so re-running payroll preserves medical claim reimbursements
    query('UPDATE hub_medical_claims SET paid_via_payroll=0, payroll_month=NULL WHERE payroll_month=?',[$yearMonth]);
    query('DELETE FROM hub_payslips WHERE `year_month`=?',[$yearMonth]);
    query('DELETE FROM hub_payroll_runs WHERE `year_month`=?',[$yearMonth]);

    $unpaidLeaveMap=is_array($b['unpaid_leave_days']??null)?$b['unpaid_leave_days']:[];
    $overridesMap=is_array($b['overrides']??null)?$b['overrides']:[];
    $approve=!empty($b['approve']);
    $runStatus=$approve?'Approved':'Draft';
    $runId=uid();
    $totBasic=0.0;$totAllow=0.0;$totTravelling=0.0;$totClaims=0.0;$totGross=0.0;
    $totEpfEe=0.0;$totEpfEr=0.0;$totSocsoEe=0.0;$totSocsoEr=0.0;
    $totEisEe=0.0;$totEisEr=0.0;$totPcb=0.0;$totOtherDed=0.0;$totNet=0.0;

    foreach($users as $usr){
        $prof=query('SELECT * FROM hub_staff_payroll_profiles WHERE user_id=?',[$usr['id']])->fetch();
        $ovr=is_array($overridesMap[$usr['id']]??null)?$overridesMap[$usr['id']]:[];

        $basic=$prof?(float)$prof['basic_salary']:0.00;
        $allowance=$prof?(float)$prof['fixed_allowance']:0.00;
        $travelling=$prof?(float)($prof['travelling_allowance']??0.00):0.00;
        $epfEeRate=$prof?(float)$prof['epf_employee_rate']:11.00;
        $epfErRate=$prof?(float)$prof['epf_employer_rate']:13.00;
        $socsoCat=$prof?$prof['socso_category']:'cat1';
        $eisActive=$prof?(bool)(int)$prof['eis_active']:true;
        $skbbkActive=($prof&&array_key_exists('skbbk_active',$prof))?(bool)(int)$prof['skbbk_active']:true;
        $pcb=array_key_exists('pcb',$ovr)?max(0.0,round((float)$ovr['pcb'],2)):($prof?(float)$prof['monthly_pcb']:0.00);

        $rawUnpaidDays=array_key_exists('unpaid_leave_days',$ovr)?$ovr['unpaid_leave_days']:($unpaidLeaveMap[$usr['id']]??0);
        $unpaidDays=min(31.0,max(0.0,round((float)$rawUnpaidDays,2)));
        $monthlyWages=round($basic+$allowance,2);
        $orpDaily=$basic>0?($basic/26):0.0;
        $unpaidDed=$unpaidDays>0?min($monthlyWages,round($orpDaily*$unpaidDays,2)):0.0;
        $earnedStatutory=round(max(0.0,$monthlyWages-$unpaidDed),2);

        $rawOther=array_key_exists('other_deductions',$ovr)&&is_array($ovr['other_deductions'])
            ?$ovr['other_deductions']
            :json_decode((string)($prof['other_deductions_json']??'[]'),true);
        $otherItems=[];$otherDedSum=0.0;
        if(is_array($rawOther)){
            foreach($rawOther as $od){
                if(!is_array($od))continue;
                $desc=trim((string)($od['description']??''));
                $amt=round((float)($od['amount']??0),2);
                if($desc!=='' && $amt>0){
                    $otherItems[]=['description'=>substr($desc,0,150),'amount'=>$amt];
                    $otherDedSum=round($otherDedSum+$amt,2);
                }
            }
        }

        // Approved claims not yet paid (or previously paid in this month)
        $approvedClaims=query("SELECT id, user_id, user_name, year, treatment_date, clinic_name, amount, notes, status FROM hub_medical_claims WHERE user_id=? AND status='Approved' AND paid_via_payroll=0",[$usr['id']])->fetchAll();
        $claimSum=0.0;
        foreach($approvedClaims as $cl){$claimSum+=(float)$cl['amount'];}

        $calc=calculateStatutoryContributions($earnedStatutory,0.0,$epfEeRate,$epfErRate,$socsoCat,$eisActive,$skbbkActive);
        $calc['travelling_allowance']=round($travelling,2);
        $calc['statutory_wages']=$calc['gross'];
        $calc['unpaid_leave_days']=$unpaidDays;
        $calc['unpaid_leave_orp']=round($orpDaily,2);
        $calc['unpaid_leave_deduction']=$unpaidDed;
        $gross=round($calc['gross']+$travelling,2);
        $totDeductions=round($calc['epf_employee']+$calc['socso_employee']+$calc['eis_employee']+$pcb+$otherDedSum,2);
        $net=round(($gross+$claimSum)-$totDeductions,2);

        $slipDetails=[
            'user'=>publicUser($usr),
            'profile'=>$prof?:[],
            'claims'=>$approvedClaims,
            'other_deductions'=>$otherItems,
            'unpaid_leave'=>['days'=>$unpaidDays,'orp'=>round($orpDaily,2),'deduction'=>$unpaidDed],
            'calculation'=>$calc,
            'net'=>$net
        ];

        $slipId=uid();
        query('INSERT INTO hub_payslips(id,run_id,user_id,user_name,user_role,`year_month`,pay_date,basic_salary,fixed_allowance,travelling_allowance,medical_claims,other_earnings,gross_salary,epf_employee,epf_employer,socso_employee,socso_employer,eis_employee,eis_employer,pcb_amount,other_deductions,total_deductions,net_salary,details_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$slipId,$runId,$usr['id'],$usr['name'],$usr['role'],$yearMonth,$payDate,$basic,$allowance,$travelling,$claimSum,0.00,$gross,$calc['epf_employee'],$calc['epf_employer'],$calc['socso_employee'],$calc['socso_employer'],$calc['eis_employee'],$calc['eis_employer'],$pcb,$otherDedSum,$totDeductions,$net,json_encode($slipDetails,JSON_UNESCAPED_UNICODE),$cutEnd.'T00:00:00+08:00']);

        // Mark claims as paid via payroll ONLY when Approved
        if($approve){
            foreach($approvedClaims as $cl){
                query('UPDATE hub_medical_claims SET paid_via_payroll=1,payroll_month=?,updated_at=? WHERE id=?',[$yearMonth,stamp(),$cl['id']]);
            }
        }

        $totBasic+=$basic;$totAllow+=$allowance;$totTravelling+=$travelling;$totClaims+=$claimSum;$totGross+=$gross;
        $totEpfEe+=$calc['epf_employee'];$totEpfEr+=$calc['epf_employer'];
        $totSocsoEe+=$calc['socso_employee'];$totSocsoEr+=$calc['socso_employer'];
        $totEisEe+=$calc['eis_employee'];$totEisEr+=$calc['eis_employer'];
        $totPcb+=$pcb;$totOtherDed+=$otherDedSum;$totNet+=$net;
    }

    query('INSERT INTO hub_payroll_runs(id,`year_month`,cutoff_start,cutoff_end,pay_date,total_basic,total_allowance,total_travelling_allowance,total_claims,total_gross,total_epf_employee,total_epf_employer,total_socso_employee,total_socso_employer,total_eis_employee,total_eis_employer,total_pcb,total_other_deductions,total_net,status,processed_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$runId,$yearMonth,$cutStart,$cutEnd,$payDate,$totBasic,$totAllow,$totTravelling,$totClaims,$totGross,$totEpfEe,$totEpfEr,$totSocsoEe,$totSocsoEr,$totEisEe,$totEisEr,$totPcb,$totOtherDed,$totNet,$runStatus,$u['id'],stamp(),stamp()]);

    audit('admin_payroll_run_process',['year_month'=>$yearMonth,'status'=>$runStatus,'total_net'=>$totNet,'total_other_deductions'=>$totOtherDed],$u['id']);
    $pdo->commit();
    $msg=$approve
        ?'Penggajian bulan '.$yearMonth.' telah diluluskan dan slip gaji digital kini aktif untuk staf.'
        :'Draf penggajian bulan '.$yearMonth.' berjaya dijana/disimpan. Sila semak potongan dan luluskan untuk muktamadkan.';
    reply(['ok'=>true,'runId'=>$runId,'status'=>$runStatus,'message'=>$msg]);
}
if($method==='GET' && $action==='admin_payroll_export_kwsp') {
    ensureHrTables();
    $yearMonth=trim((string)($_GET['year_month']??date('Y-m')));
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $slips=query('SELECT p.*, prof.ic_no, prof.epf_no FROM hub_payslips p LEFT JOIN hub_staff_payroll_profiles prof ON p.user_id = prof.user_id WHERE p.`year_month`=?',[$yearMonth])->fetchAll();
    if(empty($slips))fail(404,'Tiada rekod gaji bagi bulan '.$yearMonth.'. Sila proses penggajian dahulu.');

    $rawEpfNo=preg_replace('/[^0-9]/','',(string)($settings['epf_employer_no']??''));
    $epfEmployerNo=str_pad($rawEpfNo!==''?$rawEpfNo:'12345678',8,'0',STR_PAD_LEFT);
    $employerName=strtoupper(substr($settings['center_name']??'BERUNTUNG BRAINIAC',0,40));
    $mY=date('mY',strtotime($yearMonth.'-01'));

    $totEe=0;$totEr=0;$totWages=0;
    $detailRows=[];
    foreach($slips as $s){
        $ic=preg_replace('/[^0-9]/','',$s['ic_no']??'');
        $epfMember=preg_replace('/[^0-9]/','',$s['epf_no']??'');
        $name=strtoupper(substr($s['user_name'],0,40));
        $slipDetails=json_decode((string)($s['details_json']??'{}'),true);
        $wage=isset($slipDetails['calculation']['gross'])?(float)$slipDetails['calculation']['gross']:max(0.0,(float)$s['gross_salary']-(float)($s['travelling_allowance']??0.0));
        $ee=(float)$s['epf_employee'];
        $er=(float)$s['epf_employer'];
        $totWages+=$wage;$totEe+=$ee;$totEr+=$er;
        // Standard KWSP Borang A CSV layout
        $detailRows[]=[$ic,$epfMember,$name,number_format($wage,2,'.',''),number_format($er,2,'.',''),number_format($ee,2,'.','')];
    }

    $cell=fn($v)=>'"'.str_replace('"','""',$v).'"';
    $out="\u{FEFF}";
    $out.="BORANG A - KWSP (i-Akaun Upload File)\r\n";
    $out.="NO MAJIKAN:,".$cell($epfEmployerNo).",NAMA MAJIKAN:,".$cell($employerName).",BULAN CARUMAN:,".$cell($mY)."\r\n";
    $out.="JUMLAH PEKERJA:,".count($slips).",JUMLAH UPAH:,".number_format($totWages,2,'.','').",JUMLAH CARUMAN MAJIKAN:,".number_format($totEr,2,'.','').",JUMLAH CARUMAN PEKERJA:,".number_format($totEe,2,'.','').",JUMLAH BESAR:,".number_format($totEr+$totEe,2,'.','')."\r\n\r\n";
    $out.="NO KAD PENGENALAN,NO AHLI KWSP,NAMA PEKERJA,JUMLAH UPAH (RM),CARUMAN MAJIKAN (RM),CARUMAN PEKERJA (RM)\r\n";
    foreach($detailRows as $r){
        $out.=implode(',',array_map($cell,$r))."\r\n";
    }

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="KWSP_BorangA_'.$epfEmployerNo.'_'.$mY.'.csv"');
    echo $out;
    exit;
}
if($method==='GET' && $action==='admin_payroll_export_socso_eis') {
    ensureHrTables();
    $yearMonth=trim((string)($_GET['year_month']??date('Y-m')));
    if(!preg_match('/^\d{4}-\d{2}$/',$yearMonth))fail(422,'Format bulan tidak sah (YYYY-MM).');
    $settings=query('SELECT * FROM hub_hr_settings WHERE id=1')->fetch();
    $slips=query('SELECT p.*, prof.ic_no, prof.socso_no FROM hub_payslips p LEFT JOIN hub_staff_payroll_profiles prof ON p.user_id = prof.user_id WHERE p.`year_month`=? ORDER BY p.user_name ASC',[$yearMonth])->fetchAll();
    if(empty($slips))fail(404,'Tiada rekod gaji bagi bulan '.$yearMonth.'. Sila proses penggajian dahulu.');

    $rawSocsoCode=preg_replace('/[^A-Za-z0-9]/','',(string)($settings['socso_employer_no']??''));
    $employerCode=strtoupper(substr($rawSocsoCode!==''?$rawSocsoCode:'E00000000000',0,12));
    $rawSsm=preg_replace('/[^A-Za-z0-9\-]/','',(string)($settings['center_ssm']??''));
    $ssmNo=strtoupper(substr($rawSsm,0,20));
    $mY=date('mY',strtotime($yearMonth.'-01'));

    $lines=[];
    foreach($slips as $s){
        $ic=preg_replace('/[^A-Za-z0-9]/','',(string)($s['ic_no']??''));
        if($ic==='')$ic=preg_replace('/[^A-Za-z0-9]/','',(string)($s['socso_no']??''));
        $name=strtoupper(preg_replace('/\s+/',' ',trim((string)$s['user_name'])));
        $name=preg_replace('/[^A-Z0-9 \/\-\.@\']/','',$name);

        $slipDetails=json_decode((string)($s['details_json']??'{}'),true);
        $calc=is_array($slipDetails['calculation']??null)?$slipDetails['calculation']:[];
        $wage=isset($calc['gross'])?(float)$calc['gross']:max(0.0,(float)$s['gross_salary']-(float)($s['travelling_allowance']??0.0));
        $wageCents=(int)round(max(0.0,$wage)*100);

        $socsoErCents=(int)round(max(0.0,(float)$s['socso_employer'])*100);
        $socsoEeInvalidity=isset($calc['socso_invalidity_employee'])?(float)$calc['socso_invalidity_employee']:(float)$s['socso_employee'];
        $socsoEeSkbbk=isset($calc['socso_skbbk_employee'])?(float)$calc['socso_skbbk_employee']:0.0;
        $socsoEeCents=(int)round(max(0.0,$socsoEeInvalidity)*100);
        $skbbkCents=(int)round(max(0.0,$socsoEeSkbbk)*100);
        $eisErCents=(int)round(max(0.0,(float)$s['eis_employer'])*100);
        $eisEeCents=(int)round(max(0.0,(float)$s['eis_employee'])*100);

        // PERKESO Combine SOCSO + EIS Contribution Text File Format (Version 2.1, 278 chars/line)
        $line=
            str_pad(substr($employerCode,0,12),12,' ',STR_PAD_RIGHT).
            str_pad(substr($ssmNo,0,20),20,' ',STR_PAD_RIGHT).
            str_pad(strtoupper(substr($ic,0,12)),12,' ',STR_PAD_RIGHT).
            str_pad(substr($name,0,150),150,' ',STR_PAD_RIGHT).
            $mY.
            str_pad((string)$wageCents,14,'0',STR_PAD_LEFT).
            str_pad((string)$socsoErCents,6,'0',STR_PAD_LEFT).
            str_pad((string)$socsoEeCents,6,'0',STR_PAD_LEFT).
            str_pad((string)$eisErCents,6,'0',STR_PAD_LEFT).
            str_pad((string)$eisEeCents,6,'0',STR_PAD_LEFT).
            str_pad((string)$skbbkCents,6,'0',STR_PAD_LEFT).
            str_repeat(' ',14).
            str_repeat(' ',20);
        $lines[]=$line;
    }

    $out=implode("\r\n",$lines)."\r\n";
    header('Content-Type: text/plain; charset=utf-8');
    header('Content-Disposition: attachment; filename="PERKESO_EIS_'.$employerCode.'_'.$mY.'.txt"');
    echo $out;
    exit;
}


// User accounts management
if($method==='GET' && $action==='users') reply(['users'=>array_map('publicUser',query('SELECT * FROM hub_users ORDER BY name')->fetchAll())]);
if($method==='POST' && $action==='users') {
    [$email,$name,$role]=identity($b);$id=$b['id']??'';$active=($b['active']??true)?1:0;
    $newPassword=(string)($b['password']??'');$hash=$newPassword!==''?password($newPassword):null;
    $pdo->beginTransaction();query('SELECT id FROM hub_state WHERE id=1'.lockSuffix())->fetch();
    if(query('SELECT id FROM hub_users WHERE email=? AND id<>?',[$email,$id])->fetch()){$pdo->rollBack();fail(422,'Emel sudah digunakan.');}
    if($id){
        $old=query('SELECT * FROM hub_users WHERE id=?',[$id])->fetch();if(!$old){$pdo->rollBack();fail(404,'Pengguna tidak ditemui.');}
        if($old['role']==='admin'&&(int)$old['active']&&($role!=='admin'||!$active)&&(int)query("SELECT COUNT(*) FROM hub_users WHERE role='admin' AND active=1")->fetchColumn()<=1){$pdo->rollBack();fail(422,'Sekurang-kurangnya seorang Admin aktif diperlukan.');}
        if($id===$u['id']&&($role!=='admin'||!$active||$hash)){$pdo->rollBack();fail(422,'Gunakan Tukar kata laluan untuk akaun sendiri. Admin lain boleh menukar peranan anda.');}
        query('UPDATE hub_users SET email=?,name=?,role=?,active=?,password_hash=?,must_change=?,version=version+1 WHERE id=?',[$email,$name,$role,$active,$hash??$old['password_hash'],$hash?1:$old['must_change'],$id]);
        if($id===$u['id'])$_SESSION['version']=(int)$u['version']+1;
    }else{
        if(!$hash){$pdo->rollBack();fail(422,'Kata laluan sementara diperlukan.');}
        $id=uid();query('INSERT INTO hub_users(id,email,name,role,password_hash,active,must_change,created_at) VALUES(?,?,?,?,?,?,1,?)',[$id,$email,$name,$role,$hash,$active,stamp()]);
    }
    audit('user_updated',['id'=>$id,'role'=>$role,'active'=>$active,'password_reset'=>(bool)$hash]);$pdo->commit();reply(['ok'=>true]);
}
if($method==='GET' && $action==='admin_security_alerts') {
    $since=gmdate('Y-m-d\TH:i:s\Z',time()-86400);
    $failed24h=(int)query("SELECT COUNT(*) FROM hub_audit WHERE action='login_failed' AND created_at>=?",[$since])->fetchColumn();
    $rows=query("SELECT id, metadata, created_at FROM hub_audit WHERE action='login_failed' ORDER BY created_at DESC LIMIT 15")->fetchAll();
    $recent=array_map(static function(array $r): array {
        $m=json_decode((string)($r['metadata']??'{}'),true);
        if(!is_array($m))$m=[];
        return [
            'id'=>$r['id'],
            'created_at'=>$r['created_at'],
            'email'=>(string)($m['email']??'—'),
            'ip'=>(string)($m['ip']??'—'),
            'ua'=>(string)($m['ua']??'')
        ];
    },$rows);
    $activeLocks=(int)query('SELECT COUNT(*) FROM hub_rate WHERE attempts>8 AND expires>?',[time()])->fetchColumn();
    reply(['failed_logins_24h'=>$failed24h,'active_rate_locks'=>$activeLocks,'recent_failed_logins'=>$recent]);
}
if($method==='GET' && $action==='admin_director_summary') {
    ensureHrTables();
    $my=malaysiaNow();
    $date=trim((string)($_GET['date']??$my['date']));
    if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$date))$date=$my['date'];
    $month=trim((string)($_GET['month']??substr($date,0,7)));
    if(!preg_match('/^\d{4}-\d{2}$/',$month))$month=substr($date,0,7);

    $ts=strtotime($date.' 12:00:00');
    $dow=(int)date('N',$ts); // 1 (Mon) .. 7 (Sun)
    $weekStart=date('Y-m-d',strtotime('-'.($dow-1).' days',$ts));
    $weekEnd=date('Y-m-d',strtotime('+'.(7-$dow).' days',$ts));

    $monthStart=$month.'-01';
    $monthEnd=$month.'-'.date('t',strtotime($monthStart));
    $rangeStart=min($weekStart,$monthStart);
    $rangeEnd=max($weekEnd,$monthEnd);

    $settings=query('SELECT center_name, geofence_radius_meters, shift_hours FROM hub_hr_settings WHERE id=1')->fetch();
    $staffUsers=query("SELECT id, name, role, email FROM hub_users WHERE role IN ('admin','teacher') AND active=1 ORDER BY name")->fetchAll();
    $dayAttendance=query('SELECT * FROM hub_staff_attendance WHERE work_date=? ORDER BY clock_in ASC',[$date])->fetchAll();
    $rangeAttendance=query('SELECT * FROM hub_staff_attendance WHERE work_date>=? AND work_date<=? ORDER BY work_date DESC, clock_in ASC',[$rangeStart,$rangeEnd])->fetchAll();
    $rangeLeaves=query('SELECT id, user_id, user_name, leave_type, start_date, end_date, days_count, reason, status, admin_notes, created_at FROM hub_staff_leaves WHERE start_date<=? AND end_date>=? ORDER BY start_date DESC',[$rangeEnd,$rangeStart])->fetchAll();

    reply([
        'date'=>$date,
        'month'=>$month,
        'week_start'=>$weekStart,
        'week_end'=>$weekEnd,
        'settings'=>$settings?:['geofence_radius_meters'=>100,'shift_hours'=>8.50],
        'staff_users'=>$staffUsers,
        'day_attendance'=>$dayAttendance,
        'range_attendance'=>$rangeAttendance,
        'range_leaves'=>$rangeLeaves
    ]);
}

// Full Database Backup (Admin only)
if($method==='GET' && $action==='admin_backup_summary') {
    ensureHrTables();
    $counts=[];$totalRows=0;
    foreach($backupTables as $tbl){
        $c=(int)query('SELECT COUNT(*) FROM `'.$tbl.'`')->fetchColumn();
        $counts[$tbl]=$c;$totalRows+=$c;
    }
    $stateRow=query('SELECT revision FROM hub_state WHERE id=1')->fetch();
    $my=malaysiaNow();
    reply([
        'generated_at'=>$my['iso'],
        'state_revision'=>$stateRow?(int)$stateRow['revision']:0,
        'total_tables'=>count($backupTables),
        'total_rows'=>$totalRows,
        'counts'=>$counts,
        'backup_token_configured'=>strlen(getBackupToken($config))>=32
    ]);
}
if($method==='POST' && $action==='admin_backup_token_generate') {
    limit('backup_token:'.$u['id'],10);
    $token=bin2hex(random_bytes(32));
    $tokenFile=dirname(__DIR__).'/brainiac-private/backup_token.txt';
    $tmpFile=$tokenFile.'.tmp.'.bin2hex(random_bytes(4));
    if(@file_put_contents($tmpFile,$token."\n",LOCK_EX)===false||!@rename($tmpFile,$tokenFile)){
        @unlink($tmpFile);
        fail(500,'Gagal menyimpan token sandaran pada pelayan.');
    }
    @chmod($tokenFile,0600);
    audit('admin_backup_token_generate',[],$u['id']);
    reply(['ok'=>true,'token'=>$token,'message'=>'Token auto-backup baharu berjaya dijana.']);
}
if($method==='POST' && $action==='admin_backup_export') {
    limit('backup:'.$u['id'],20);
    ensureHrTables();
    $format=strtolower(trim((string)($b['format']??'sql')));
    if(!in_array($format,['sql','json'],true))fail(422,'Format sandaran tidak sah. Pilih sql atau json.');
    audit('admin_backup_export',['format'=>$format,'tables'=>count($backupTables)],$u['id']);
    streamDatabaseBackup($pdo,$backupTables,$format,(string)$u['name'],(string)$u['email']);
}

fail(404,'Tindakan tidak ditemui.');
